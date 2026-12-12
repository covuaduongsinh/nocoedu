import type { RepositoryPolicy } from '@nocobase/db';
import { buildSort } from '@nocobase/repository-input';

import { anyOf } from './filters.js';
import { asText } from './names.js';
import {
  allocateFifo,
  fromLedger,
  type AllocationResult,
  type PackageInput,
} from './phan-bo-goi.js';
import { todayVn } from './so-du.js';

/**
 * Reads the packages and the balance ledger of students and works out which sessions were deducted from which package
 * (`phan-bo-goi.ts`). The one place that does it: the package detail (`/goiHoc/chiTiet`), the student file
 * (`/hocVien/hoSo360`) and the club-wide reports all call it, so they cannot disagree. `loadAllocations` is the batch
 * version (D1-04a); `loadAllocation` of one student is its special case.
 */

type Row = Record<string, unknown>;

interface Queryable {
  query: {
    selectFrom: (table: never) => unknown;
  };
}

type PolicyReader =
  | {
      repository(name: string): {
        withPolicy(policy: RepositoryPolicy): unknown;
      };
      connection(): Queryable;
    }
  | {
      repository(name: string): {
        withPolicy(policy: RepositoryPolicy): unknown;
      };
      readonly query: Queryable['query'];
    };

const queryableOf = (database: PolicyReader): Queryable =>
  'connection' in database && typeof database.connection === 'function'
    ? database.connection()
    : { query: (database as { query: Queryable['query'] }).query };

export interface SessionInfo {
  readonly buoiHocId: number;
  readonly lopId: number;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly trangThai: string;
  /** Explicit package chosen by staff (`eduDiemDanh.goiHocId`), or `null` for automatic FIFO. */
  readonly goiHocId: number | null;
}

export interface StudentAllocation {
  readonly packages: readonly Row[];
  /** The session behind each attendance row named by the ledger. */
  readonly sessions: ReadonlyMap<number, SessionInfo>;
  readonly result: AllocationResult;
}

/**
 * The club's calendar day (Vietnam time) of a stored value. A timestamp is read as UTC, so an entry made at 02:00 on
 * the 11th in Hanoi (19:00 on the 10th UTC) belongs to the 11th; a plain `YYYY-MM-DD` is already a calendar day.
 */
export const toDay = (value: unknown): string => {
  if (value instanceof Date) return todayVn(value);
  const raw = asText(value);
  if (raw.length <= 10) return raw;
  const iso = raw.replace(' ', 'T');
  const stamp = new Date(/(?:Z|[+-]\d\d:?\d\d)$/u.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(stamp.getTime()) ? raw.slice(0, 10) : todayVn(stamp);
};

/** Reads every page of a query (the server returns at most 100 rows at a time). */
export async function readAll(
  page: (limit: number, offset: number) => Promise<readonly Row[]>,
  max = 20_000,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; offset < max; offset += 100) {
    const batch = await page(100, offset);
    rows.push(...batch);
    if (batch.length < 100) break;
  }
  return rows;
}

/** The session behind each attendance row: day, start time, class and status. */
export async function sessionsOf(
  connection: Queryable,
  attendanceIds: readonly number[],
): Promise<Map<number, SessionInfo>> {
  const q = connection.query as unknown as {
    selectFrom: (table: string) => {
      select: (columns: string[]) => {
        where: (
          column: string,
          op: string,
          value: unknown,
        ) => { execute: () => Promise<Row[]> };
      };
    };
  };
  const result = new Map<number, SessionInfo>();
  for (let i = 0; i < attendanceIds.length; i += 200) {
    const chunk = attendanceIds.slice(i, i + 200);
    const marks = await q
      .selectFrom('eduDiemDanh')
      .select(['id', 'buoiHocId', 'trangThai', 'goiHocId'])
      .where('id', 'in', chunk)
      .execute();
    const sessionIds = [...new Set(marks.map((row) => Number(row.buoiHocId)))];
    if (sessionIds.length === 0) continue;
    const sessions = await q
      .selectFrom('eduBuoiHoc')
      .select(['id', 'lopId', 'ngay', 'gioBatDau'])
      .where('id', 'in', sessionIds)
      .execute();
    const byId = new Map(sessions.map((row) => [Number(row.id), row]));
    for (const mark of marks) {
      const session = byId.get(Number(mark.buoiHocId));
      result.set(Number(mark.id), {
        buoiHocId: Number(mark.buoiHocId),
        lopId: Number(session?.lopId),
        ngay: asText(session?.ngay),
        gioBatDau: asText(session?.gioBatDau),
        trangThai: asText(mark.trangThai),
        goiHocId: mark.goiHocId == null ? null : Number(mark.goiHocId),
      });
    }
  }
  return result;
}

/** Most students one batch may ask for; a report over more than that works in several batches. */
export const MAX_ALLOCATION_BATCH = 20_000;
/** Rows of one read: the ledger of a whole club for a year is a few hundred thousand rows. */
const MAX_ROWS = 1_000_000;
const IN_CHUNK = 500;

/**
 * Where the rows come from. `policy`: the packages and the ledger through the policies of the caller (a student the
 * caller may not see simply has no rows). `checked`: raw reads for ids the caller has already checked, for a report
 * over many students; the caller is responsible for having passed `edu.goiHoc` and `edu.soDu` view and for the scope
 * of the ids.
 */
export type AllocationSource =
  | {
      readonly kind: 'policy';
      readonly packages: RepositoryPolicy;
      readonly ledger: RepositoryPolicy;
    }
  | { readonly kind: 'checked' };

interface RawSelect {
  selectFrom: (table: string) => {
    select: (columns: string[]) => {
      where: (
        column: string,
        op: string,
        value: unknown,
      ) => { orderBy: (column: string) => { execute: () => Promise<Row[]> } };
    };
  };
}

/** The rows of `table` of these students, in id order, from the source. */
async function readOf(
  database: PolicyReader,
  source: AllocationSource,
  table: 'eduGoiHoc' | 'eduSoDuNhatKy',
  ids: readonly number[],
): Promise<Row[]> {
  const rows: Row[] = [];
  if (source.kind === 'policy') {
    const policy = table === 'eduGoiHoc' ? source.packages : source.ledger;
    const sort = buildSort((s) => s.field('id').asc());
    for (let i = 0; i < ids.length; i += 100) {
      const filter = anyOf('hocVienId', ids.slice(i, i + 100));
      rows.push(
        ...(await readAll(
          async (limit, offset) =>
            (
              database.repository(table).withPolicy(policy) as {
                findMany(input: unknown): Promise<Row[]>;
              }
            ).findMany({ filter, sort, limit, offset }),
          MAX_ROWS,
        )),
      );
    }
    return rows;
  }
  const q = queryableOf(database).query as unknown as RawSelect;
  const columns =
    table === 'eduGoiHoc'
      ? [
          'id',
          'hocVienId',
          'soBuoi',
          'donGia',
          'thanhTien',
          'ngayMua',
          'trangThai',
          'loai',
        ]
      : [
          'id',
          'hocVienId',
          'thayDoi',
          'lyDo',
          'goiHocId',
          'diemDanhId',
          'daoNguocId',
          'createdAt',
        ];
  for (let i = 0; i < ids.length; i += IN_CHUNK)
    rows.push(
      ...(await q
        .selectFrom(table)
        .select(columns)
        .where('hocVienId', 'in', ids.slice(i, i + IN_CHUNK))
        .orderBy('id')
        .execute()),
    );
  return rows;
}

/** The allocation of one student from its rows: the pure step shared by every caller. */
function allocationOf(
  packages: readonly Row[],
  ledger: readonly Row[],
  sessions: ReadonlyMap<number, SessionInfo>,
): StudentAllocation {
  const sessionTime = new Map(
    [...sessions].map(([id, info]) => [id, `${info.ngay} ${info.gioBatDau}`]),
  );
  const pinnedPackage = new Map(
    [...sessions].map(([id, info]) => [id, info.goiHocId]),
  );
  const { deductions, adjustments } = fromLedger(
    ledger.map((row) => ({
      id: Number(row.id),
      thayDoi: Number(row.thayDoi),
      lyDo: asText(row.lyDo),
      goiHocId: row.goiHocId == null ? null : Number(row.goiHocId),
      diemDanhId: row.diemDanhId == null ? null : Number(row.diemDanhId),
      daoNguocId: row.daoNguocId == null ? null : Number(row.daoNguocId),
      ngay: toDay(row.createdAt),
    })),
    sessionTime,
    pinnedPackage,
  );
  const inputs: PackageInput[] = [
    ...packages.map((row) => ({
      goiHocId: Number(row.id),
      soBuoi: Number(row.soBuoi),
      ngayMua: asText(row.ngayMua),
      thuTu: Number(row.id),
      hieuLuc: asText(row.trangThai) === 'hieu_luc',
      loai:
        asText(row.loai) === 'chuyen_so_du'
          ? ('chuyen_so_du' as const)
          : ('mua' as const),
    })),
    ...adjustments,
  ];
  return { packages, sessions, result: allocateFifo(inputs, deductions) };
}

/**
 * The allocation of every student in `hocVienIds`, from one read of the packages, one of the ledger and one of the
 * sessions behind it, then the rules of `phan-bo-goi.ts` applied to each student on their own rows. Every asked id has
 * an entry, with nothing in it when the source returned no row for that student.
 */
export async function loadAllocations(
  database: PolicyReader,
  hocVienIds: readonly number[],
  source: AllocationSource,
): Promise<Map<number, StudentAllocation>> {
  const ids = [...new Set(hocVienIds)];
  if (ids.length > MAX_ALLOCATION_BATCH)
    throw new RangeError(
      `At most ${MAX_ALLOCATION_BATCH} students in one allocation batch.`,
    );
  const result = new Map<number, StudentAllocation>();
  if (ids.length === 0) return result;
  const group = (rows: readonly Row[]) => {
    const byStudent = new Map<number, Row[]>();
    for (const row of rows) {
      const list = byStudent.get(Number(row.hocVienId)) ?? [];
      list.push(row);
      byStudent.set(Number(row.hocVienId), list);
    }
    return byStudent;
  };
  const packages = group(await readOf(database, source, 'eduGoiHoc', ids));
  const ledger = group(await readOf(database, source, 'eduSoDuNhatKy', ids));
  const attendanceIds = [
    ...new Set(
      [...ledger.values()]
        .flat()
        .filter((row) => row.diemDanhId != null)
        .map((row) => Number(row.diemDanhId)),
    ),
  ];
  const sessions = await sessionsOf(queryableOf(database), attendanceIds);
  for (const id of ids) {
    const rows = ledger.get(id) ?? [];
    const own = new Map<number, SessionInfo>();
    for (const row of rows) {
      const info =
        row.diemDanhId == null
          ? undefined
          : sessions.get(Number(row.diemDanhId));
      if (info) own.set(Number(row.diemDanhId), info);
    }
    result.set(id, allocationOf(packages.get(id) ?? [], rows, own));
  }
  return result;
}

/** One student: the special case of `loadAllocations`. */
export async function loadAllocation(
  database: PolicyReader,
  hocVienId: number,
  packagePolicy: RepositoryPolicy,
  ledgerPolicy: RepositoryPolicy,
): Promise<StudentAllocation> {
  const all = await loadAllocations(database, [hocVienId], {
    kind: 'policy',
    packages: packagePolicy,
    ledger: ledgerPolicy,
  });
  return all.get(hocVienId) as StudentAllocation;
}
