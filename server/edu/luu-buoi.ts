import type { DatabaseConnection, RepositoryPolicy } from '@nocobase/db';
import { z } from 'zod';

import { eduError } from '../routes/edu-support.js';
import { lockSessionRule, saveAttendanceRow } from './balance.js';
import { lessonRef, rosterOf } from './danh-sach-buoi.js';
import { refreshTaughtKnowledge } from './kien-thuc-doc.js';
import { MAX_SKILLS_PER_SESSION } from './kien-thuc.js';
import { asText } from './names.js';
import { readAllRows } from './read-all.js';
import {
  asBoolean,
  ATTENDANCE_STATUSES,
  isLowBalance,
  NO_MAKEUP_STATUS,
} from './so-du.js';

/**
 * The three writes of a lesson: the register, the content with the awareness scores, and the skills taught. Each is the
 * body of its own route (`/diemDanh/luu`, `/buoiHoc/noiDung/luu`, `/buoiHoc/kyNang/luu`) and of `/buoiHoc/luuTron`,
 * which runs them in one transaction, so a lesson saved at once moves exactly the same balances and writes the same
 * ledger rows as the three calls. The caller resolves every policy before opening the transaction.
 */
const Id = z.coerce.number().int().positive();
const Text = z.string().trim().max(2000).nullish();

export const RegisterList = z
  .array(
    z.object({
      hocVienId: Id,
      trangThai: z.enum(ATTENDANCE_STATUSES),
      daLamBtvn: z.boolean().default(false),
      nhanXet: z.string().trim().max(500).nullish(),
    }),
  )
  .min(1)
  .max(200);

export const SessionContent = z.object({
  keHoachDay: Text,
  kienThucMoi: Text,
  giaoBtvn: Text,
  keHoachBuoiSau: Text,
});

export const AwarenessList = z
  .array(
    z.object({
      hocVienId: Id,
      diem: z.number().int().min(0).max(10).nullable(),
    }),
  )
  .max(200);

export const TaughtChoice = z.object({
  nhomId: Id.nullable().default(null),
  kyNangIds: z.array(Id).max(MAX_SKILLS_PER_SESSION),
});

export const CONTENT_FIELDS = [
  'keHoachDay',
  'kienThucMoi',
  'giaoBtvn',
  'keHoachBuoiSau',
] as const;

/** A list that names a student twice is refused before anything is written. */
export function assertEachStudentOnce(
  list: readonly { readonly hocVienId: number }[],
  field: string,
): void {
  if (new Set(list.map((entry) => entry.hocVienId)).size !== list.length) {
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_DUPLICATE_STUDENT',
      'A student appears twice in the list.',
      field,
    );
  }
}

export interface SavedMark {
  readonly hocVienId: number;
  readonly diemDanhId: number;
  readonly soBuoiDaTru: number;
  /** `null` for a student the caller may mark but not read (a make-up student, one who moved class). */
  readonly soBuoiConLai: number | null;
  readonly canhBao: boolean;
}

/** The register of one session: the marks, the balances they move, and what the students present have learned. */
export async function writeRegister(
  connection: DatabaseConnection,
  input: {
    readonly buoiHocId: number;
    readonly danhSach: z.infer<typeof RegisterList>;
  },
  policies: {
    readonly attendance: RepositoryPolicy;
    readonly session: RepositoryPolicy | undefined;
    readonly student: RepositoryPolicy | undefined;
  },
  userId: string,
): Promise<SavedMark[]> {
  const session = policies.session
    ? await connection
        .repository('eduBuoiHoc')
        .withPolicy(policies.session)
        .findOne({ filter: { id: input.buoiHocId } })
    : null;
  if (!session)
    throw eduError('NOT_FOUND', 'EDU_SESSION_NOT_FOUND', 'Session not found.');
  const lop = await connection.query
    .selectFrom('eduLop')
    .select('coSoId')
    .where('id', '=', Number(session.lopId))
    .executeTakeFirstOrThrow();
  // The rule in force is fixed on the session the first time its register is saved (see `lockSessionRule`).
  const { excusedDeducts, unexcusedDeducts } = await lockSessionRule(
    connection,
    input.buoiHocId,
    Number(lop.coSoId),
  );
  const students = policies.student
    ? connection.repository('eduHocVien').withPolicy(policies.student)
    : null;
  // Who is on the list of this lesson (V-05): they may be marked even when the caller may not read their profile.
  const roster = await rosterOf(connection.query, lessonRef(session));
  // A late absence notice decides nothing by itself (V-09): the coach says what happened before the register saves.
  const sent = new Set(input.danhSach.map((entry) => entry.hocVienId));
  for (const [id, entry] of roster) {
    if (entry.notice === 'muon' && !entry.marked && !sent.has(id)) {
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_LATE_NOTICE_UNMARKED',
        'Mark every student whose absence was reported late.',
        'danhSach',
      );
    }
  }
  const rows: SavedMark[] = [];

  for (const entry of input.danhSach) {
    const onList = roster.get(entry.hocVienId);
    const readable = students
      ? await students.findOne({ filter: { id: entry.hocVienId } })
      : null;
    const student =
      readable ??
      (students && onList
        ? await connection.query
            .selectFrom('eduHocVien')
            .select(['id', 'coSoId', 'trangThai'])
            .where('id', '=', entry.hocVienId)
            .executeTakeFirst()
        : null);
    if (!student)
      throw eduError(
        'NOT_FOUND',
        'EDU_STUDENT_NOT_FOUND',
        'Student not found.',
      );
    const before = onList?.marked
      ? await connection.query
          .selectFrom('eduDiemDanh')
          .select(['id', 'trangThai', 'daLamBtvn', 'nhanXet', 'soBuoiDaTru'])
          .where('buoiHocId', '=', input.buoiHocId)
          .where('hocVienId', '=', entry.hocVienId)
          .executeTakeFirst()
      : undefined;
    const unchanged =
      before !== undefined &&
      before.trangThai === entry.trangThai &&
      asBoolean(before.daLamBtvn) === entry.daLamBtvn &&
      asText(before.nhanXet) === asText(entry.nhanXet);
    const otherBranch = Number(student.coSoId) !== Number(lop.coSoId);
    // A student who has since moved to another branch keeps the line as it is: sending it back changes nothing.
    if (otherBranch && unchanged) {
      rows.push({
        hocVienId: entry.hocVienId,
        diemDanhId: Number(before.id),
        soBuoiDaTru: Number(before.soBuoiDaTru),
        soBuoiConLai: null,
        canhBao: false,
      });
      continue;
    }
    // The line of a student on hold is read only.
    if (before && !unchanged && student.trangThai === 'tam_nghi') {
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_STUDENT_FROZEN',
        'The student is on hold: this line cannot be changed.',
        'danhSach',
      );
    }
    if (otherBranch) {
      throw eduError(
        'INVALID_ARGUMENT',
        'EDU_STUDENT_OTHER_BRANCH',
        'The student does not belong to the branch of this class.',
        'danhSach',
      );
    }
    const trial = Boolean(onList?.trial) && student.trangThai === 'hoc_thu';
    // A child who comes to try is never charged, so "excused, no make-up", which always deducts, is not for him.
    if (trial && entry.trangThai === NO_MAKEUP_STATUS) {
      throw eduError(
        'FAILED_PRECONDITION',
        'EDU_NO_MAKEUP_OFF',
        'A trial child cannot be marked "excused, no make-up".',
        'danhSach',
      );
    }
    const saved = await saveAttendanceRow(
      connection,
      policies.attendance,
      {
        buoiHocId: input.buoiHocId,
        hocVienId: entry.hocVienId,
        trangThai: entry.trangThai,
        daLamBtvn: entry.daLamBtvn,
        nhanXet: entry.nhanXet,
      },
      // A child who comes to try (D2-02a) is never charged for missing the lesson.
      trial
        ? { excusedDeducts: false, unexcusedDeducts: false }
        : { excusedDeducts, unexcusedDeducts },
      userId,
    );
    rows.push({
      hocVienId: entry.hocVienId,
      diemDanhId: saved.diemDanhId,
      soBuoiDaTru: saved.soBuoiDaTru,
      soBuoiConLai: readable ? saved.soBuoiConLai : null,
      canhBao: readable ? isLowBalance(saved.soBuoiConLai) : false,
    });
  }
  await connection.query
    .updateTable('eduBuoiHoc')
    .set({ trangThai: 'da_diem_danh' })
    .where('id', '=', input.buoiHocId)
    .execute();
  // The students marked present learn the skills taught in this session; one corrected to absent loses them
  // (GĐ 4). Written here, in the register's transaction, after the students were checked against the scope.
  await refreshTaughtKnowledge(connection.query, input.buoiHocId);
  return rows;
}

/**
 * The content of a session and the awareness scores. The caller has checked that the session is in the caller's scope.
 * A score is written only for a student who already has an attendance row; nothing here touches a balance.
 */
export async function writeSessionContent(
  connection: DatabaseConnection,
  input: {
    readonly buoiHocId: number;
    readonly noiDung?: z.infer<typeof SessionContent>;
    readonly yThuc?: z.infer<typeof AwarenessList>;
  },
  attendancePolicy: RepositoryPolicy,
): Promise<void> {
  if (input.noiDung) {
    // Only the fields that were sent change; an empty text clears a field.
    const values: Record<string, string | null> = {};
    for (const field of CONTENT_FIELDS) {
      const value = input.noiDung[field];
      if (value !== undefined) values[field] = value || null;
    }
    if (Object.keys(values).length > 0) {
      await connection.query
        .updateTable('eduBuoiHoc')
        .set(values)
        .where('id', '=', input.buoiHocId)
        .execute();
    }
  }
  const attendance = connection
    .repository('eduDiemDanh')
    .withPolicy(attendancePolicy);
  for (const score of input.yThuc ?? []) {
    const row = await attendance.findOne({
      filter: (f) =>
        f.and([
          f.number('buoiHocId').eq(input.buoiHocId),
          f.number('hocVienId').eq(score.hocVienId),
        ]),
    });
    if (!row) {
      throw eduError(
        'NOT_FOUND',
        'EDU_ATTENDANCE_NOT_FOUND',
        'Take the attendance of this student first.',
        'yThuc',
      );
    }
    await connection.query
      .updateTable('eduDiemDanh')
      .set({ yThucDiem: score.diem })
      .where('id', '=', Number(row.id))
      .execute();
  }
}

/**
 * Replaces the skills taught in one session for one group (or the whole class). The caller has checked the session, the
 * group and that every skill is active.
 */
export async function writeTaughtSkills(
  connection: DatabaseConnection,
  input: {
    readonly buoiHocId: number;
    readonly lopId: number;
    readonly nhomId: number | null;
    readonly kyNangIds: readonly number[];
  },
  taughtPolicy: RepositoryPolicy,
): Promise<{ added: number; removed: number }> {
  const repository = connection
    .repository('eduBuoiHocKyNang')
    .withPolicy(taughtPolicy);
  const current = (
    await readAllRows(
      connection,
      'eduBuoiHocKyNang',
      taughtPolicy,
      { buoiHocId: input.buoiHocId },
      2000,
    )
  ).filter(
    (row) => (row.nhomId == null ? null : Number(row.nhomId)) === input.nhomId,
  );
  const keep = new Set(input.kyNangIds);
  let removed = 0;
  const present = new Set<number>();
  for (const row of current) {
    const skill = Number(row.kyNangId);
    if (keep.has(skill) && !present.has(skill)) {
      present.add(skill);
      continue;
    }
    await repository.deleteOne({ filter: { id: Number(row.id) } });
    removed += 1;
  }
  let added = 0;
  for (const skill of keep) {
    if (present.has(skill)) continue;
    const created = await repository.createOne({
      values: {
        buoiHocId: input.buoiHocId,
        lopId: input.lopId,
        kyNangId: skill,
        nhomId: input.nhomId,
      },
    });
    // A create is not limited by the record scope: read the row back. A substitute or assistant sees the session but
    // not the class, so the whole transaction is rolled back.
    if (
      !(await repository.findOne({
        filter: { id: Number(created.record.id) },
      }))
    )
      throw eduError(
        'PERMISSION_DENIED',
        'EDU_OUT_OF_SCOPE',
        'You may not choose the skills of this class.',
      );
    added += 1;
  }
  // The students already marked present learn what was added; those of a removed skill lose the row it wrote.
  await refreshTaughtKnowledge(connection.query, input.buoiHocId);
  return { added, removed };
}
