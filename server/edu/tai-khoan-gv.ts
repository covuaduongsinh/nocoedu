import {
  isUniqueConstraintViolation,
  type DatabaseManager,
} from '@nocobase/db';

import { eduError } from '../routes/edu-support.js';
import { asText } from './names.js';

/**
 * The bank account a coach is paid into (E-09 PR1 of `docs/plans/2026-12-12-ke-hoach-hoc-tu-edumanager.md`).
 *
 * Personal data of an adult (decision "Câu 2"): table `eduTaiKhoanGv`, one row per coach, never in a record API, the
 * MCP tools, an audit body or a log. Only `/hoSoGv/taiKhoan/*` (`edu.hoSoGv` `manage`, the administrator) reads and
 * writes it, and what it answers carries the last four digits of the number, never the whole of it.
 *
 * The bank is its 6-digit NAPAS BIN (the code VietQR takes, e.g. 970436): the application keeps no list of banks, so the
 * code is checked for its form only.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** A BIN: six digits. */
export const BANK_BIN = /^\d{6}$/u;
/** An account number once spaces, dots and dashes are taken out: 6 to 19 digits. */
export const ACCOUNT_NUMBER = /^\d{6,19}$/u;
/** A holder once normalised: Latin capitals and single spaces, 2 to 70 characters. */
export const HOLDER_NAME = /^[A-Z](?:[A-Z ]{0,68}[A-Z])$/u;

/** "Nguyễn Văn  Đức" → "NGUYEN VAN DUC", the way a bank prints the holder of an account. */
export function normaliseHolder(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/gu, 'D')
    .toUpperCase()
    .replace(/\s+/gu, ' ')
    .trim();
}

/** "0123 456-789" → "0123456789". */
export function normaliseAccountNumber(value: string): string {
  return value.replace(/[\s.-]/gu, '');
}

/** The last four digits only: what a screen shows. */
export function maskAccountNumber(value: string): string {
  return `•••• ${value.slice(-4)}`;
}

export interface PayeeAccountInput {
  readonly userId: string;
  readonly maNganHang: string;
  readonly soTaiKhoan: string;
  readonly tenChuTaiKhoan: string;
}

/** What leaves the server: never the whole number. */
export interface PayeeAccountView {
  readonly id: number;
  readonly userId: string;
  readonly maNganHang: string;
  readonly soTaiKhoanCuoi: string;
  readonly tenChuTaiKhoan: string;
  readonly ghiLuc: string;
}

const viewOf = (row: Record<string, unknown>): PayeeAccountView => {
  const ghiLuc = row.ghiLuc;
  return {
    id: Number(row.id),
    userId: asText(row.userId),
    maNganHang: asText(row.maNganHang),
    soTaiKhoanCuoi: maskAccountNumber(asText(row.soTaiKhoan)),
    tenChuTaiKhoan: asText(row.tenChuTaiKhoan),
    ghiLuc: ghiLuc instanceof Date ? ghiLuc.toISOString() : asText(ghiLuc),
  };
};

async function assertCoachProfile(q: Query, userId: string): Promise<void> {
  const profile = await q
    .selectFrom('eduHoSoGv')
    .select('id')
    .where('userId', '=', userId)
    .executeTakeFirst();
  if (!profile)
    throw eduError(
      'NOT_FOUND',
      'EDU_COACH_PROFILE_NOT_FOUND',
      'The coach has no profile.',
      'userId',
    );
}

/** The account of a coach, masked; null when none is kept. */
export async function payeeAccountOf(
  q: Query,
  userId: string,
): Promise<PayeeAccountView | null> {
  const row = await q
    .selectFrom('eduTaiKhoanGv')
    .selectAll()
    .where('userId', '=', userId)
    .executeTakeFirst();
  return row ? viewOf(row) : null;
}

/**
 * Keeps the account of a coach, replacing the one kept before: saving the same thing twice leaves one row, so the
 * route needs no operation key (and no receipt ever holds a digest or a copy of the number). The input is already
 * normalised and checked by the route. Not in a transaction: the row is updated when there is one, else inserted, and
 * an insert that loses a race to another first save (the unique `userId`) updates the row the other one wrote.
 */
export async function savePayeeAccount(
  q: Query,
  input: PayeeAccountInput,
  nguoiGhiId: string,
): Promise<PayeeAccountView> {
  await assertCoachProfile(q, input.userId);
  const values = {
    maNganHang: input.maNganHang,
    soTaiKhoan: input.soTaiKhoan,
    tenChuTaiKhoan: input.tenChuTaiKhoan,
    nguoiGhiId,
    ghiLuc: new Date(),
  };
  const update = () =>
    q
      .updateTable('eduTaiKhoanGv')
      .set(values)
      .where('userId', '=', input.userId)
      .execute();
  const existing = await q
    .selectFrom('eduTaiKhoanGv')
    .select('id')
    .where('userId', '=', input.userId)
    .executeTakeFirst();
  if (existing) await update();
  else
    try {
      await q
        .insertInto('eduTaiKhoanGv')
        .values({ userId: input.userId, ...values })
        .execute();
    } catch (error) {
      if (!isUniqueConstraintViolation(error)) throw error;
      await update();
    }
  const saved = await payeeAccountOf(q, input.userId);
  if (!saved) throw new Error('The payee account was not saved.');
  return saved;
}

/** Forgets the account of a coach; the id of the row removed, or null when none was kept. */
export async function removePayeeAccount(
  q: Query,
  userId: string,
): Promise<number | null> {
  const row = await q
    .selectFrom('eduTaiKhoanGv')
    .select('id')
    .where('userId', '=', userId)
    .executeTakeFirst();
  if (!row) return null;
  await q
    .deleteFrom('eduTaiKhoanGv')
    .where('id', '=', Number(row.id))
    .execute();
  return Number(row.id);
}
