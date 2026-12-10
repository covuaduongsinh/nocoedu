import type { DatabaseManager } from '@nocobase/db';
import { z } from 'zod';

import { LIEN_HE_OPEN_STATUSES } from '../../shared/edu-lien-he-status.js';
import { utmKey } from '../../shared/edu-marketing.js';

import { addDays, todayVn } from './so-du.js';
import { asText, normalizePhone } from './names.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

/**
 * The intake gate of D2-03a: every form (dsc.edu.vn, a landing page, NocoCRM) ends in `receiveRegistration`. The route
 * checks the secret and the limits; this file holds what is decided about the data, so the webhook alias and the new
 * endpoint cannot drift apart.
 */
export const INTAKE_SOURCES = [
  'website',
  'facebook',
  'zalo',
  'gioi_thieu',
  'su_kien',
  'nococrm',
  'khac',
] as const;
export type IntakeSource = (typeof INTAKE_SOURCES)[number];

/** A contact that is still open and was made in this many days is "the same family": no second one is made. */
export const DUPLICATE_WINDOW_DAYS = 90;
/** The author written on the care-log row an intake adds: there is no signed-in person. */
export const INTAKE_ACTOR = 'system:tiep-nhan';
/** The address a request counts under when the sender gave none. */
export const UNKNOWN_CLIENT = 'unknown';

const mark = z.string().trim().max(100).optional();

/** The body of `POST /tiepNhan/dangKy`. The branch is named by its code (`coSoMa`), never by an id. */
export const TiepNhanInput = z.object({
  hoTen: z.string().trim().min(1).max(191),
  soDienThoai: z.string().trim().min(8).max(20),
  coSoMa: z.string().trim().min(1).max(32).optional(),
  nguon: z.enum(INTAKE_SOURCES).default('website'),
  utmSource: mark,
  utmMedium: mark,
  utmCampaign: mark,
  utmContent: mark,
  /** The page the form was on. Only the path is kept: the query string may carry anything. */
  trangDich: z.string().trim().max(400).optional(),
  ghiChu: z.string().trim().max(1000).optional(),
  dongY: z.literal(true),
  phienBanDieuKhoan: z.string().trim().max(32).optional(),
  /** The sender's own key: a request sent twice with it changes nothing the second time. */
  khoaTiepNhan: z.string().trim().min(1).max(100).optional(),
  /** A honeypot: a person never sees it, a bot fills it. */
  website: z.string().max(200).optional(),
  /** The address of the visitor, as the sender's server saw it. Read only when the secret was right; never stored. */
  clientIp: z.string().trim().max(64).optional(),
});
export type TiepNhan = z.infer<typeof TiepNhanInput>;

/** `/dang-ky?x=1#a` and `https://dsc.edu.vn/dang-ky?x=1` both become `/dang-ky`; nothing else is kept. */
export function landingPath(value: string | undefined): string | null {
  if (!value) return null;
  let path = value;
  if (/^[a-z][a-z0-9+.-]*:\/\//iu.test(path)) {
    const rest = path.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/iu, '');
    path = rest || '/';
  }
  path = path.split(/[?#]/u)[0] ?? '';
  if (!path) return null;
  if (!path.startsWith('/')) path = `/${path}`;
  return path.slice(0, 191);
}

/** `eduLienHe.ghiChu` is `string(500)`; Postgres rejects a longer value, so a long note is cut and marked. */
export function intakeNote(prefix: string, note: string | undefined): string {
  if (!note) return prefix;
  const text = `${prefix} ${note}`;
  return text.length <= 500 ? text : `${text.slice(0, 499)}…`;
}

export type IntakeResult =
  | { kind: 'created'; lienHeId: number }
  | { kind: 'duplicate'; lienHeId: number }
  | { kind: 'repeat' };

export interface IntakeOptions {
  /** The branch code to use when the request names none (`EDU_INTAKE_DEFAULT_CO_SO`). */
  readonly defaultCoSoMa?: string | null;
  /** The old webhook always had an answer: with no branch named and no default it takes the first branch. */
  readonly firstBranchFallback?: boolean;
  /** A branch the old webhook named by id. */
  readonly coSoId?: number | null;
  /** The call-back day of a new contact; today when left out, null for none. */
  readonly ngayNhac?: string | null;
  /** False for the alias: a lead from NocoCRM carries no consent of its own. */
  readonly consent: boolean;
  /** The note, already composed and cut to fit the column. */
  readonly note: string | null;
  readonly kenh: string;
  readonly now?: Date;
}

export class IntakeBranchError extends Error {
  readonly reason = 'EDU_BRANCH_NOT_FOUND';
}

async function pickBranch(
  q: Query,
  input: Pick<TiepNhan, 'coSoMa'>,
  options: IntakeOptions,
): Promise<number> {
  if (options.coSoId) {
    const row = await q
      .selectFrom('eduCoSo')
      .select('id')
      .where('id', '=', options.coSoId)
      .executeTakeFirst();
    if (row) return Number(row.id);
    throw new IntakeBranchError('There is no such branch.');
  }
  const code = input.coSoMa ?? options.defaultCoSoMa ?? null;
  if (code) {
    const row = await q
      .selectFrom('eduCoSo')
      .select('id')
      .where('ma', '=', code)
      .executeTakeFirst();
    if (row) return Number(row.id);
    throw new IntakeBranchError('There is no such branch.');
  }
  if (options.firstBranchFallback) {
    const row = await q
      .selectFrom('eduCoSo')
      .select('id')
      .orderBy('id', 'asc')
      .executeTakeFirst();
    if (row) return Number(row.id);
  }
  throw new IntakeBranchError('There is no branch to attach the lead to.');
}

/**
 * Takes one registration. The same phone in the same branch with a contact that is still open and not older than 90
 * days does not make a second contact: it adds one incoming care-log row and puts the call-back on today. The sender's
 * key makes a repeat harmless.
 */
export async function receiveRegistration(
  q: Query,
  input: TiepNhan,
  options: IntakeOptions,
): Promise<IntakeResult> {
  const today = todayVn(options.now);
  const key = input.khoaTiepNhan ?? null;
  const phone = normalizePhone(input.soDienThoai);

  if (key) {
    const seen = await q
      .selectFrom('eduLienHe')
      .select('id')
      .where('khoaTiepNhan', '=', key)
      .executeTakeFirst();
    if (seen) return { kind: 'repeat' };
    const seenTalk = await q
      .selectFrom('eduTuongTac')
      .select('id')
      .where('externalId', '=', `tn:${key}`)
      .executeTakeFirst();
    if (seenTalk) return { kind: 'repeat' };
  }

  const coSoId = await pickBranch(q, input, options);
  const since = addDays(today, -DUPLICATE_WINDOW_DAYS);
  const open = await q
    .selectFrom('eduLienHe')
    .select(['id', 'soDienThoai', 'trangThai'])
    .where('coSoId', '=', coSoId)
    .where('ngayTao', '>=', since)
    .where('trangThai', 'in', [...LIEN_HE_OPEN_STATUSES])
    .execute();
  const same = open.find(
    (row) => normalizePhone(asText(row.soDienThoai)) === phone,
  );

  if (same) {
    const lienHeId = Number(same.id);
    await q
      .insertInto('eduTuongTac')
      .values({
        coSoId,
        lienHeId,
        phuHuynhId: null,
        hocVienId: null,
        kenh: 'tin_nhan',
        chieu: 'den',
        ketQua: 'hen_lai',
        loai: 'cham_soc',
        diemHaiLong: null,
        noiDung: null,
        ngay: today,
        gio: null,
        henLai: today,
        nguoiGhiId: INTAKE_ACTOR,
        externalId: key ? `tn:${key}` : null,
        createdAt: options.now ?? new Date(),
      })
      .execute();
    await q
      .updateTable('eduLienHe')
      .set({ ngayNhac: today })
      .where('id', '=', lienHeId)
      .execute();
    return { kind: 'duplicate', lienHeId };
  }

  // The campaign whose link brought the family, if one is written down.
  const campaign = input.utmCampaign
    ? await q
        .selectFrom('eduChienDich')
        .select('id')
        .where('utmCampaign', '=', utmKey(input.utmCampaign))
        .executeTakeFirst()
    : undefined;
  await q
    .insertInto('eduLienHe')
    .values({
      chienDichId: campaign ? Number(campaign.id) : null,
      hoTen: input.hoTen,
      soDienThoai: phone || input.soDienThoai,
      coSoId,
      trangThai: 'moi',
      kenh: options.kenh,
      ghiChu: options.note,
      ngayNhac: options.ngayNhac === undefined ? today : options.ngayNhac,
      ngayTao: today,
      nguon: input.nguon,
      utmSource: input.utmSource ?? null,
      utmMedium: input.utmMedium ?? null,
      utmCampaign: input.utmCampaign ?? null,
      utmContent: input.utmContent ?? null,
      trangDich: landingPath(input.trangDich),
      chapNhanLienHeLuc: options.consent ? (options.now ?? new Date()) : null,
      phienBanDieuKhoan: options.consent
        ? (input.phienBanDieuKhoan ?? null)
        : null,
      khoaTiepNhan: key,
    })
    .execute();
  const made = await q
    .selectFrom('eduLienHe')
    .select('id')
    .where('coSoId', '=', coSoId)
    .where('soDienThoai', '=', phone || input.soDienThoai)
    .orderBy('id', 'desc')
    .executeTakeFirst();
  return { kind: 'created', lienHeId: Number(made?.id) };
}
