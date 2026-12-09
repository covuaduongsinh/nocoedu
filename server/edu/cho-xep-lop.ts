import type { DatabaseManager } from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { FREEZE_ACTIVE } from './bao-luu.js';
import { todayVn } from './so-du.js';
import { recordStatusChange } from './trang-thai-hv.js';

/**
 * The waiting list (L4-3). "Chờ xếp lớp" (`cho_xep_lop`) IS the waiting list (decision 16): the list is the students with
 * that status and no class; the table `eduChoXepLop` only keeps where each one came from and when he joined. There is no
 * deposit, so nothing here touches the cash book. The one function that puts a student on the list is
 * `addToWaitingList`, so a lead closed in NocoCRM (through the intake gate D2-03a, which calls it) and a hand entry
 * write the same thing.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];
type Queryable = { readonly query: Query };

export const WAITING_SOURCES = [
  'nhap_tay',
  'lead_chot',
  'quay_lai_sau_nghi',
] as const;
export type WaitingSource = (typeof WAITING_SOURCES)[number];

export const WAITING = 'cho';
export const PLACED = 'da_xep';

const refused = (reason: string, message: string, field?: string) =>
  eduError('FAILED_PRECONDITION', reason, message, field);

/** Puts a student on the waiting list: status `cho_xep_lop`, no class, one row that says where he came from. */
export async function addToWaitingList(
  connection: Queryable,
  request: {
    student: {
      id: number;
      coSoId: number;
      lopId: number | null;
      trangThai: string;
    };
    nguon: WaitingSource;
    ghiChu: string | undefined;
    userId: string;
  },
): Promise<{ id: number }> {
  const { student } = request;
  if (student.trangThai === 'cho_xep_lop')
    throw refused(
      'EDU_ALREADY_WAITING',
      'This student is already on the waiting list.',
    );
  if (student.trangThai === 'dang_hoc' && student.lopId !== null)
    throw refused(
      'EDU_STUDENT_IN_CLASS',
      'A student who is learning in a class is not put on the waiting list.',
    );
  const frozen = await connection.query
    .selectFrom('eduBaoLuu')
    .select('id')
    .where('hocVienId', '=', student.id)
    .where('trangThai', '=', FREEZE_ACTIVE)
    .executeTakeFirst();
  if (frozen)
    throw refused(
      'EDU_FREEZE_ALREADY_ACTIVE',
      'This student has a freeze running: bring him back from it instead.',
    );
  const moved = await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'cho_xep_lop', lopId: null })
    .where('id', '=', student.id)
    .where('trangThai', '=', student.trangThai)
    .execute();
  if (moved.updatedCount !== 1)
    throw refused(
      'EDU_CELL_CHANGED',
      'Someone else has just changed this student. Reload and try again.',
    );
  await recordStatusChange(connection.query, {
    hocVienId: student.id,
    coSoId: student.coSoId,
    tuTrangThai: student.trangThai,
    denTrangThai: 'cho_xep_lop',
    ghiChu: request.ghiChu ?? null,
    nguon: 'giao_dien',
    nguoiThucHienId: request.userId,
  });
  await connection.query
    .insertInto('eduChoXepLop')
    .values({
      hocVienId: student.id,
      coSoId: student.coSoId,
      nguon: request.nguon,
      ngayVaoCho: todayVn(),
      ghiChu: request.ghiChu ?? null,
      trangThai: WAITING,
      nguoiTaoId: request.userId,
      createdAt: new Date(),
    })
    .execute();
  const row = await connection.query
    .selectFrom('eduChoXepLop')
    .select('id')
    .where('hocVienId', '=', student.id)
    .where('trangThai', '=', WAITING)
    .orderBy('id', 'desc')
    .limit(1)
    .executeTakeFirstOrThrow();
  return { id: Number(row.id) };
}

/** Places a waiting student in a class of his branch: status `dang_hoc`, the class set, the row closed. */
export async function placeFromWaitingList(
  connection: Queryable,
  request: {
    student: { id: number; coSoId: number; trangThai: string };
    lopId: number;
    userId: string;
  },
): Promise<void> {
  const { student } = request;
  if (student.trangThai !== 'cho_xep_lop')
    throw refused(
      'EDU_NOT_WAITING',
      'Only a student on the waiting list can be placed.',
    );
  const lop = await connection.query
    .selectFrom('eduLop')
    .select('coSoId')
    .where('id', '=', request.lopId)
    .executeTakeFirst();
  if (!lop)
    throw eduError('NOT_FOUND', 'EDU_CLASS_NOT_FOUND', 'Class not found.');
  if (Number(lop.coSoId) !== student.coSoId)
    throw refused(
      'EDU_CLASS_OTHER_BRANCH',
      'The class must be of the same branch.',
      'lopId',
    );
  const moved = await connection.query
    .updateTable('eduHocVien')
    .set({ trangThai: 'dang_hoc', lopId: request.lopId })
    .where('id', '=', student.id)
    .where('trangThai', '=', 'cho_xep_lop')
    .execute();
  if (moved.updatedCount !== 1)
    throw refused(
      'EDU_CELL_CHANGED',
      'Someone else has just changed this student. Reload and try again.',
    );
  await recordStatusChange(connection.query, {
    hocVienId: student.id,
    coSoId: student.coSoId,
    tuTrangThai: 'cho_xep_lop',
    denTrangThai: 'dang_hoc',
    ghiChu: 'Xếp lớp từ danh sách chờ',
    nguon: 'giao_dien',
    nguoiThucHienId: request.userId,
  });
  await connection.query
    .updateTable('eduChoXepLop')
    .set({
      trangThai: PLACED,
      lopId: request.lopId,
      ngayXepLop: todayVn(),
      nguoiXepId: request.userId,
    })
    .where('hocVienId', '=', student.id)
    .where('trangThai', '=', WAITING)
    .execute();
}
