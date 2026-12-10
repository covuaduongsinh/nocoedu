import type { DatabaseManager } from '@nocobase/db';

import {
  DANG_KY_CHO_SUAT,
  DANG_KY_HUY,
  DANG_KY_XAC_NHAN,
} from '../../shared/edu-su-kien.js';
import { asText } from './names.js';
import { placeFor, promotable, seatsTaken, type Seat } from './su-kien.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The writes of a registration. Every caller holds the lock `edu:su-kien` and runs them inside one transaction. */
export async function readSeats(
  query: Query,
  suKienId: number,
): Promise<Seat[]> {
  const rows = await query
    .selectFrom('eduSuKienDangKy')
    .select(['id', 'soNguoi', 'trangThai', 'createdAt'])
    .where('suKienId', '=', suKienId)
    .execute();
  return rows.map((row) => ({
    id: Number(row.id),
    soNguoi: Number(row.soNguoi),
    trangThai: asText(row.trangThai),
    createdAt: new Date(row.createdAt as string | number | Date).getTime(),
  }));
}

export async function promoteWaiting(
  query: Query,
  suKienId: number,
  capacity: number,
): Promise<number> {
  const ids = promotable(capacity, await readSeats(query, suKienId));
  for (const id of ids) {
    await query
      .updateTable('eduSuKienDangKy')
      .set({ trangThai: DANG_KY_XAC_NHAN })
      .where('id', '=', id)
      .execute();
  }
  return ids.length;
}

export interface NewRegistration {
  readonly suKienId: number;
  readonly coSoId: number;
  readonly capacity: number;
  readonly khoaTrung: string;
  readonly soNguoi: number;
  readonly hocVienId: number | null;
  readonly lienHeId: number | null;
  readonly hoTenThamGia: string | null;
  readonly namSinh: number | null;
  readonly fideId: string | null;
  readonly congKhaiTen: boolean;
  readonly nguoiTaoId: string;
}

export interface Registered {
  readonly id: number;
  readonly trangThai: string;
  /** True when this person was already registered: nothing changed. */
  readonly daCo: boolean;
}

export async function findRegistration(
  query: Query,
  suKienId: number,
  khoaTrung: string,
): Promise<Registered | undefined> {
  const row = await query
    .selectFrom('eduSuKienDangKy')
    .select(['id', 'trangThai'])
    .where('suKienId', '=', suKienId)
    .where('khoaTrung', '=', khoaTrung)
    .executeTakeFirst();
  if (!row || asText(row.trangThai) === DANG_KY_HUY) return undefined;
  return { id: Number(row.id), trangThai: asText(row.trangThai), daCo: true };
}

/** Confirms or queues one registration. A cancelled one of the same person comes back at the end of the queue. */
export async function register(
  query: Query,
  input: NewRegistration,
): Promise<Registered> {
  const existing = await findRegistration(
    query,
    input.suKienId,
    input.khoaTrung,
  );
  if (existing) return existing;
  const trangThai = placeFor(
    input.capacity,
    seatsTaken(await readSeats(query, input.suKienId)),
    input.soNguoi,
  );
  const { capacity, ...columns } = input;
  const values = { ...columns, trangThai, createdAt: new Date() };
  const cancelled = await query
    .selectFrom('eduSuKienDangKy')
    .select('id')
    .where('suKienId', '=', input.suKienId)
    .where('khoaTrung', '=', input.khoaTrung)
    .executeTakeFirst();
  if (cancelled) {
    await query
      .updateTable('eduSuKienDangKy')
      .set(values)
      .where('id', '=', Number(cancelled.id))
      .execute();
  } else {
    await query.insertInto('eduSuKienDangKy').values(values).execute();
  }
  const made = await query
    .selectFrom('eduSuKienDangKy')
    .select('id')
    .where('suKienId', '=', input.suKienId)
    .where('khoaTrung', '=', input.khoaTrung)
    .executeTakeFirstOrThrow();
  const id = Number(made.id);
  // Checked again after the write: the event never holds more confirmed people than it has seats.
  if (
    trangThai === DANG_KY_XAC_NHAN &&
    seatsTaken(await readSeats(query, input.suKienId)) > capacity
  ) {
    await query
      .updateTable('eduSuKienDangKy')
      .set({ trangThai: DANG_KY_CHO_SUAT })
      .where('id', '=', id)
      .execute();
    return { id, trangThai: DANG_KY_CHO_SUAT, daCo: false };
  }
  return { id, trangThai, daCo: false };
}
