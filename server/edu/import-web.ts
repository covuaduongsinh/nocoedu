import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import { endAccessOnNewChild } from './cong-phu-huynh.js';
import {
  REQUIRED_COLUMNS,
  nameKey,
  parseCsv,
  readRow,
  type Candidate,
  type ImportProblem,
} from './import-csv.js';
import { levelOrder } from './levels.js';
import { asText, codeFromId, tempCode } from './names.js';

/**
 * Import of students and their parents from a CSV file uploaded on the students page: a preview that writes nothing,
 * then a confirmation that writes everything in one transaction or nothing at all.
 *
 * Row rules are those of `import-csv.ts` (name, birth year, 10-digit phone, level key). What differs from the command
 * line import is how a repeat is treated, matching the Lark import (`lark/ke-hoach.ts`): a student or a parent that
 * already exists is never created again, only the missing link is added, so a file can be run twice.
 *
 * - A student is the same one when the normalized name, the birth year and the branch agree.
 * - A parent is the same one when the phone number agrees, but only among the parents the caller may see (a parent of
 *   another branch is never reused: that would link the caller to it; `/phuHuynh/taoMoi` does the same).
 * - A row whose student already has a parent with that phone changes nothing (`hocVienTrung`).
 * - The same student and phone twice in one file is a mistake (`DUPLICATE_IN_FILE`).
 *
 * The report holds counts and reason codes by line number — never a name or a phone number (knowledge document 05).
 */
export const MAX_IMPORT_ROWS = 2000;
/** Characters of the CSV text the server accepts (about 500 KB). */
export const MAX_IMPORT_CHARS = 512 * 1024;

export interface ImportCounts {
  /** Students that will be created. */
  readonly hocVienMoi: number;
  /** Rows whose student already has this parent: nothing changes. */
  readonly hocVienTrung: number;
  /** Rows whose student exists and only gets a new parent link. */
  readonly chiLienKet: number;
  readonly phuHuynhMoi: number;
  readonly phuHuynhDungLai: number;
  readonly lienKetMoi: number;
}

export interface WebImportReport extends ImportCounts {
  readonly rows: number;
  readonly problems: readonly { line: number; code: ImportProblem }[];
  /** Rows that are allowed but worth a look: they attach to a student who has left (`da_nghi`). */
  readonly warnings: readonly {
    line: number;
    code: 'STUDENT_LEFT' | 'POSSIBLE_DUPLICATE' | 'STUDENT_WITHOUT_PARENT';
  }[];
  /** CSV rows that changed data (0 on a preview or when there are problems). */
  readonly written: number;
  /** Parent portal links ended because a row tied a child to their parent (set by a confirmed import). */
  readonly soLinkThuHoi?: number;
}

export interface ImportScope {
  readonly branchIds: ReadonlySet<number>;
  readonly classIds: ReadonlySet<number>;
}

type Query = ReturnType<DatabaseManager['connection']>['query'];

interface Step {
  readonly row: Candidate;
  readonly action: 'tao' | 'lien_ket' | 'trung';
  readonly studentKey: string;
}

export interface ImportPlan {
  readonly report: WebImportReport;
  readonly steps: readonly Step[];
  readonly students: ReadonlyMap<string, number>;
  readonly parents: ReadonlyMap<string, number>;
  readonly links: ReadonlySet<string>;
}

const studentKeyOf = (c: Candidate): string =>
  `${nameKey(c.hoTen)}|${c.namSinh}|${c.coSoId}`;
const linkKey = (studentId: number, parentId: number): string =>
  `${studentId}:${parentId}`;

const empty = (
  rows: number,
  problems: WebImportReport['problems'],
): WebImportReport => ({
  rows,
  problems,
  warnings: [],
  written: 0,
  hocVienMoi: 0,
  hocVienTrung: 0,
  chiLienKet: 0,
  phuHuynhMoi: 0,
  phuHuynhDungLai: 0,
  lienKetMoi: 0,
});

/**
 * Reads the file and the database and works out what an import would do. Writes nothing.
 * `reusableParents` answers which of the phones belong to a parent the caller may see (id by phone).
 */
export async function planImport(
  query: Query,
  csvText: string,
  scope: ImportScope,
  reusableParents: (
    phones: readonly string[],
  ) => Promise<ReadonlyMap<string, number>>,
): Promise<ImportPlan> {
  const none = {
    steps: [],
    students: new Map<string, number>(),
    parents: new Map<string, number>(),
    links: new Set<string>(),
  };
  if (csvText.length > MAX_IMPORT_CHARS) {
    return {
      ...none,
      report: empty(0, [{ line: 1, code: 'FILE_TOO_LARGE' }]),
    };
  }
  if (csvText.includes('\u0000')) {
    return {
      ...none,
      report: empty(0, [{ line: 1, code: 'BAD_ENCODING' }]),
    };
  }
  const table = parseCsv(csvText);
  const rowCount = Math.max(table.length - 1, 0);
  const header = (table[0] ?? []).map((value) => value.trim());
  if (
    REQUIRED_COLUMNS.some((name) => !header.includes(name)) ||
    csvText.includes('\uFFFD')
  ) {
    return {
      ...none,
      report: empty(rowCount, [
        {
          line: 1,
          code: csvText.includes('\uFFFD') ? 'BAD_ENCODING' : 'MISSING_COLUMN',
        },
      ]),
    };
  }
  if (rowCount > MAX_IMPORT_ROWS) {
    return {
      ...none,
      report: empty(rowCount, [
        { line: MAX_IMPORT_ROWS + 2, code: 'TOO_MANY_ROWS' },
      ]),
    };
  }
  const column = (row: string[], name: string): string =>
    (row[header.indexOf(name)] ?? '').trim();

  // Only the branches and classes in the caller's scope are looked up. One that exists elsewhere answers exactly like
  // one that does not exist, so a branch manager cannot learn which codes other branches use.
  const branches = new Map<string, number>();
  const pausedBranches = new Set<number>();
  for (const row of await query
    .selectFrom('eduCoSo')
    .select(['id', 'ma', 'trangThai'])
    .execute()) {
    const id = Number(row.id);
    if (!scope.branchIds.has(id)) continue;
    branches.set(asText(row.ma), id);
    if (row.trangThai === 'tam_dung') pausedBranches.add(id);
  }
  const classes = new Map<string, { id: number; coSoId: number }>();
  const closedClasses = new Set<number>();
  for (const row of await query
    .selectFrom('eduLop')
    .select(['id', 'ma', 'coSoId', 'trangThai'])
    .execute()) {
    const id = Number(row.id);
    if (!scope.classIds.has(id)) continue;
    classes.set(asText(row.ma), { id, coSoId: Number(row.coSoId) });
    if (row.trangThai === 'da_dong') closedClasses.add(id);
  }

  // Pass 1: validate every row.
  const problems: { line: number; code: ImportProblem }[] = [];
  const candidates: Candidate[] = [];
  // A closed class or a paused branch only stops a row that would create a student there; a row that matches a student
  // who is already in it (a file exported earlier and imported again) is a duplicate and changes nothing.
  const blocked = new Map<number, ImportProblem>();
  // Rows with every parent column empty (an exported student who has no parent yet): they can only match a student that
  // already exists; they never create anything.
  const withoutParent: { line: number; key: string }[] = [];
  const PARENT_COLUMNS = [
    'phuHuynhHoTen',
    'phuHuynhSdt',
    'phuHuynhZalo',
    'quanHe',
  ];
  table.slice(1).forEach((row, index) => {
    const line = index + 2;
    if (
      PARENT_COLUMNS.every((name) => column(row, name) === '') &&
      column(row, 'hoTen') !== '' &&
      column(row, 'namSinh') !== '' &&
      column(row, 'coSoMa') !== ''
    ) {
      const year = Number(column(row, 'namSinh'));
      if (
        !Number.isInteger(year) ||
        year < 1950 ||
        year > new Date().getFullYear()
      ) {
        problems.push({ line, code: 'BAD_YEAR' });
        return;
      }
      const coSoId = branches.get(column(row, 'coSoMa'));
      if (coSoId === undefined) {
        problems.push({ line, code: 'UNKNOWN_BRANCH' });
        return;
      }
      withoutParent.push({
        line,
        key: `${nameKey(column(row, 'hoTen'))}|${year}|${coSoId}`,
      });
      return;
    }
    const read = readRow(row, line, column, { branches, classes });
    if ('code' in read) {
      problems.push(read);
      return;
    }
    if (pausedBranches.has(read.coSoId))
      blocked.set(read.line, 'BRANCH_PAUSED');
    else if (read.lopId !== null && closedClasses.has(read.lopId))
      blocked.set(read.line, 'CLASS_CLOSED');
    candidates.push(read);
  });

  // The students already in the branches of the file, with the phones of their parents.
  const branchIds = [
    ...new Set([
      ...candidates.map((c) => c.coSoId),
      ...withoutParent.map((r) => Number(r.key.split('|')[2])),
    ]),
  ];
  const students = new Map<string, number[]>();
  const left = new Set<number>();
  const idsOfStudents = new Set<number>();
  for (const part of chunks(branchIds, 200)) {
    for (const row of await query
      .selectFrom('eduHocVien')
      .select(['id', 'hoTen', 'namSinh', 'coSoId', 'trangThai'])
      .where('coSoId', 'in', part)
      .execute()) {
      const key = `${nameKey(asText(row.hoTen))}|${Number(row.namSinh)}|${Number(row.coSoId)}`;
      students.set(key, [...(students.get(key) ?? []), Number(row.id)]);
      idsOfStudents.add(Number(row.id));
      if (row.trangThai === 'da_nghi') left.add(Number(row.id));
    }
  }
  const phoneOfParent = new Map<number, string>();
  const links = new Set<string>();
  const phonesLinked = new Map<number, Set<string>>();
  for (const part of chunks([...idsOfStudents], 200)) {
    for (const link of await query
      .selectFrom('eduHocVienPhuHuynh')
      .select(['hocVienId', 'phuHuynhId'])
      .where('hocVienId', 'in', part)
      .execute()) {
      links.add(linkKey(Number(link.hocVienId), Number(link.phuHuynhId)));
      phoneOfParent.set(Number(link.phuHuynhId), '');
    }
  }
  for (const part of chunks([...phoneOfParent.keys()], 200)) {
    for (const row of await query
      .selectFrom('eduPhuHuynh')
      .select(['id', 'soDienThoai'])
      .where('id', 'in', part)
      .execute())
      phoneOfParent.set(Number(row.id), asText(row.soDienThoai));
  }
  for (const key of links) {
    const [studentId, parentId] = key.split(':').map(Number) as [
      number,
      number,
    ];
    const set = phonesLinked.get(studentId) ?? new Set<string>();
    set.add(phoneOfParent.get(parentId) ?? '');
    phonesLinked.set(studentId, set);
  }
  const parents = new Map(
    await reusableParents([...new Set(candidates.map((c) => c.phone))]),
  );

  // Pass 2: decide what each row does, in file order, so a later row sees what an earlier row creates.
  const steps: Step[] = [];
  const counts = {
    hocVienMoi: 0,
    hocVienTrung: 0,
    chiLienKet: 0,
    phuHuynhMoi: 0,
    phuHuynhDungLai: 0,
    lienKetMoi: 0,
  };
  // Decide, for every key of the file (name, year, branch), which student its rows stand for. Each row is matched on its
  // own phone, never on the phone of the first row of the key (that put a family on the wrong child). The rows of a key
  // are merged only when they all point at the same existing student, or when none points at an existing one (one new
  // child with several parents: nothing in the file tells them apart). Anything else is refused row by row.
  const rowsOfKey = new Map<string, Candidate[]>();
  for (const row of candidates) {
    const key = studentKeyOf(row);
    rowsOfKey.set(key, [...(rowsOfKey.get(key) ?? []), row]);
  }
  const resolved = new Map<string, number | null>();
  const warnings: {
    line: number;
    code: 'STUDENT_LEFT' | 'POSSIBLE_DUPLICATE' | 'STUDENT_WITHOUT_PARENT';
  }[] = [];
  const refused = new Set<number>();
  for (const [key, rows] of rowsOfKey) {
    const existingIds = students.get(key) ?? [];
    const matches = rows.map((row) =>
      existingIds.filter((id) => phonesLinked.get(id)?.has(row.phone)),
    );
    const targets = new Set(matches.flat());
    const mixed =
      targets.size === 1 && matches.some((match) => match.length === 0);
    if (matches.some((m) => m.length > 1) || targets.size > 1 || mixed) {
      for (const row of rows) {
        problems.push({ line: row.line, code: 'AMBIGUOUS_STUDENT' });
        refused.add(row.line);
      }
      continue;
    }
    resolved.set(key, [...targets][0] ?? null);
    if (targets.size === 0) {
      // A student of this key exists but no row matches any of his parents' phones: the import cannot tell whether this
      // is a sibling with the same name and year or the same child with another contact, so it creates a new student
      // and says so (also when the existing one has no parent on file at all).
      if (existingIds.length > 0 && rows[0]) {
        warnings.push({ line: rows[0].line, code: 'POSSIBLE_DUPLICATE' });
      }
    }
  }
  const studentsOfRun = new Map<string, number>();
  for (const [key, id] of resolved) if (id !== null) studentsOfRun.set(key, id);
  const createdKeys = new Set<string>();
  // Phones that earlier rows of this file already attached to a student.
  const phonesInFile = new Map<string, Set<string>>();
  const parentSeen = new Set<string>();
  for (const row of candidates) {
    if (refused.has(row.line)) continue;
    const studentKey = studentKeyOf(row);
    if (phonesInFile.get(studentKey)?.has(row.phone)) {
      problems.push({ line: row.line, code: 'DUPLICATE_IN_FILE' });
      continue;
    }
    const studentId = resolved.get(studentKey) ?? undefined;
    if (
      studentId !== undefined &&
      phonesLinked.get(studentId)?.has(row.phone)
    ) {
      counts.hocVienTrung += 1;
      // The row matches a child who has left: nothing is changed, but the person importing should know.
      if (left.has(studentId)) {
        warnings.push({ line: row.line, code: 'STUDENT_LEFT' });
      }
      steps.push({ row, action: 'trung', studentKey });
      continue;
    }
    const stopped = blocked.get(row.line);
    if (stopped) {
      problems.push({ line: row.line, code: stopped });
      continue;
    }
    const exists = studentId !== undefined || createdKeys.has(studentKey);
    if (exists) {
      counts.chiLienKet += 1;
    } else {
      counts.hocVienMoi += 1;
      createdKeys.add(studentKey);
    }
    if (parents.has(row.phone) || parentSeen.has(row.phone)) {
      counts.phuHuynhDungLai += 1;
    } else {
      counts.phuHuynhMoi += 1;
    }
    parentSeen.add(row.phone);
    counts.lienKetMoi += 1;
    const set = phonesInFile.get(studentKey) ?? new Set<string>();
    set.add(row.phone);
    phonesInFile.set(studentKey, set);
    steps.push({ row, action: exists ? 'lien_ket' : 'tao', studentKey });
  }
  for (const { line, key } of withoutParent) {
    const found = students.get(key) ?? [];
    if (found.length > 1 || (found.length === 0 && !createdKeys.has(key))) {
      // Several students share the key: nothing is guessed. None: a parent is needed to create one.
      problems.push({
        line,
        code: found.length > 1 ? 'AMBIGUOUS_STUDENT' : 'MISSING_FIELD',
      });
      continue;
    }
    // Exactly one student already there: nothing to write; say so, so a whole exported file can be imported again.
    counts.hocVienTrung += 1;
    warnings.push({ line, code: 'STUDENT_WITHOUT_PARENT' });
  }
  problems.sort((a, b) => a.line - b.line);
  warnings.sort((a, b) => a.line - b.line);
  return {
    report: { ...empty(rowCount, problems), ...counts, warnings },
    steps,
    students: studentsOfRun,
    parents,
    links,
  };
}

export interface ImportRepositories {
  readonly hocVien: RepositoryPolicy;
}

/**
 * Writes a plan with no problems in one transaction and returns the report with `written` set. Each collection is
 * written through the policy of the `import` action; parents and links are created like `/phuHuynh/taoMoi` does,
 * after the scope checks of the plan.
 */
export async function applyImport(
  database: DatabaseManager,
  plan: ImportPlan,
  policies: ImportRepositories,
  log: (query: Query) => Promise<void>,
): Promise<WebImportReport> {
  const studentIds = new Map(plan.students);
  const parentIds = new Map(plan.parents);
  const links = new Set(plan.links);
  let written = 0;
  let soLinkThuHoi = 0;
  await database.transaction(async (connection) => {
    for (const { row, action, studentKey } of plan.steps) {
      if (action === 'trung') continue;
      let studentId = studentIds.get(studentKey);
      if (studentId === undefined) {
        const student = await connection
          .repository('eduHocVien')
          .withPolicy(policies.hocVien)
          .createOne({
            values: {
              ma: tempCode(),
              hoTen: row.hoTen,
              namSinh: row.namSinh,
              levelKey: row.levelKey,
              levelOrder: levelOrder(row.levelKey) ?? 1,
              lopId: row.lopId,
              coSoId: row.coSoId,
              trangThai: row.trangThai,
              ghiChuHlv: null,
              soBuoiConLai: 0,
            },
          });
        studentId = Number(student.record.id);
        await connection.query
          .updateTable('eduHocVien')
          .set({ ma: codeFromId('HS', studentId) })
          .where('id', '=', studentId)
          .execute();
        studentIds.set(studentKey, studentId);
      }
      let parentId = parentIds.get(row.phone);
      if (parentId === undefined) {
        const parent = await connection.repository('eduPhuHuynh').createOne({
          values: {
            ma: tempCode(),
            hoTen: row.parentName,
            soDienThoai: row.phone,
            zalo: row.zalo,
            ghiChu: null,
          },
        });
        parentId = Number(parent.record.id);
        await connection.query
          .updateTable('eduPhuHuynh')
          .set({ ma: codeFromId('PH', parentId) })
          .where('id', '=', parentId)
          .execute();
        parentIds.set(row.phone, parentId);
      }
      if (!links.has(linkKey(studentId, parentId))) {
        if (await endAccessOnNewChild(connection.query, parentId))
          soLinkThuHoi += 1;
        await connection.repository('eduHocVienPhuHuynh').createOne({
          values: {
            hocVienId: studentId,
            phuHuynhId: parentId,
            quanHe: row.quanHe,
            // The first parent of a student is the main contact; later rows add contacts.
            lienHeChinh: action === 'tao',
          },
        });
        links.add(linkKey(studentId, parentId));
      }
      written += 1;
    }
    await log(connection.query);
  });
  return { ...plan.report, written, soLinkThuHoi };
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
}
