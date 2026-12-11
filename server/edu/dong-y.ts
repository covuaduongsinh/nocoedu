import type { DatabaseManager } from '@nocobase/db';

import {
  CONSENT_PURPOSES,
  type ConsentPurpose,
  type ParentConsent,
  type ParentConsentPage,
} from '../../shared/edu-dong-y.js';
import { DIEU_KHOAN_DONG_Y, PHIEN_BAN_DONG_Y } from './dieu-khoan.js';
import { chunksOf } from './read-all.js';
import { asBoolean, todayVn } from './so-du.js';

/**
 * Whether a consent is in force, and the consents a parent gives in the portal (D4-07).
 *
 * `eduDongY` is a history: an answer is a new row, a withdrawal sets `rutLaiLuc` on a row and deletes nothing. **In
 * force** means: among the rows of this child and purpose that were not withdrawn, the newest one says yes. So a later
 * "no" cancels an earlier "yes", and withdrawing the last "yes" ends it. Anything that shows a child to others, or
 * counts who consented, asks here and never writes its own query.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The channel of an answer given in the parent portal through a private link. */
export const PORTAL_CONSENT_CHANNEL = 'cong_ph_link';

/** A child of this age or older agrees too, besides the parent. */
export const CHILD_CONSENT_AGE = 7;

const timeOf = (value: unknown): number =>
  value == null ? 0 : new Date(value as string).getTime();

const newer = (
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): boolean => {
  const gap = timeOf(a.thoiDiem) - timeOf(b.thoiDiem);
  return gap > 0 || (gap === 0 && Number(a.id) > Number(b.id));
};

/** The students (all, or those among `hocVienIds`) whose consent for `mucDich` is in force. */
export async function studentsWithConsent(
  query: Query,
  mucDich: ConsentPurpose,
  hocVienIds?: readonly number[],
): Promise<Set<number>> {
  const parts: (readonly number[] | null)[] =
    hocVienIds === undefined ? [null] : [...chunksOf([...hocVienIds], 400)];
  const latest = new Map<
    number,
    { thoiDiem: unknown; id: unknown; dongY: unknown }
  >();
  for (const part of parts) {
    if (part && !part.length) continue;
    let select = query
      .selectFrom('eduDongY')
      .select(['id', 'hocVienId', 'dongY', 'thoiDiem'])
      .where('mucDich', '=', mucDich)
      .where('rutLaiLuc', 'is', null);
    if (part) select = select.where('hocVienId', 'in', [...part]);
    for (const row of await select.execute()) {
      const hocVienId = Number(row.hocVienId);
      const current = latest.get(hocVienId);
      const answer = {
        id: row.id,
        thoiDiem: row.thoiDiem,
        dongY: row.dongY,
      };
      if (!current || newer(answer, current)) latest.set(hocVienId, answer);
    }
  }
  return new Set(
    [...latest].filter(([, row]) => asBoolean(row.dongY)).map(([id]) => id),
  );
}

/** Whether the consent of one student for one purpose is in force today. */
export async function dongYHieuLuc(
  query: Query,
  hocVienId: number,
  mucDich: ConsentPurpose,
): Promise<boolean> {
  return (await studentsWithConsent(query, mucDich, [hocVienId])).has(
    hocVienId,
  );
}

/**
 * Whether the child must agree too. With only a birth year the child is counted as old enough from the year they turn
 * 7, and with neither date nor year the question is asked: asking a child who is still 6 costs nothing, not asking one
 * who is 7 does.
 */
export function needsChildAgreement(
  child: { readonly ngaySinh?: unknown; readonly namSinh?: unknown },
  today: string = todayVn(),
): boolean {
  const birthDay =
    typeof child.ngaySinh === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/u.test(child.ngaySinh)
      ? child.ngaySinh
      : null;
  if (birthDay) {
    const seventh = `${Number(birthDay.slice(0, 4)) + CHILD_CONSENT_AGE}${birthDay.slice(4)}`;
    return seventh <= today;
  }
  const year = Number(child.namSinh);
  if (!Number.isInteger(year) || year <= 0) return true;
  return Number(today.slice(0, 4)) - year >= CHILD_CONSENT_AGE;
}

/** Whether this student needs to agree too, read from the database. */
export async function childMustAgree(
  query: Query,
  hocVienId: number,
): Promise<boolean> {
  const child = await query
    .selectFrom('eduHocVien')
    .select(['ngaySinh', 'namSinh'])
    .where('id', '=', hocVienId)
    .executeTakeFirst();
  return needsChildAgreement(child ?? {});
}

const consentRows = (query: Query, hocVienId: number) =>
  query
    .selectFrom('eduDongY')
    .select([
      'id',
      'phuHuynhId',
      'mucDich',
      'dongY',
      'phienBanDieuKhoan',
      'thoiDiem',
      'kenh',
      'rutLaiLuc',
    ])
    .where('hocVienId', '=', hocVienId)
    .execute();

type ConsentRow = Awaited<ReturnType<typeof consentRows>>[number];

/** The newest row that was not withdrawn. */
const standing = (rows: readonly ConsentRow[]): ConsentRow | undefined =>
  rows
    .filter((row) => row.rutLaiLuc == null)
    .reduce<ConsentRow | undefined>(
      (best, row) => (!best || newer(row, best) ? row : best),
      undefined,
    );

function stateOf(
  mucDich: ConsentPurpose,
  rows: readonly ConsentRow[],
): ParentConsent {
  const current = standing(rows);
  const day = (time: number): string => todayVn(new Date(time));
  if (current && asBoolean(current.dongY))
    return {
      mucDich,
      trangThai: 'dong_y',
      ngay: day(timeOf(current.thoiDiem)),
    };
  const withdrawn = Math.max(0, ...rows.map((row) => timeOf(row.rutLaiLuc)));
  if (withdrawn && (!current || withdrawn > timeOf(current.thoiDiem)))
    return { mucDich, trangThai: 'da_rut', ngay: day(withdrawn) };
  if (current)
    return {
      mucDich,
      trangThai: 'tu_choi',
      ngay: day(timeOf(current.thoiDiem)),
    };
  return { mucDich, trangThai: 'chua_tra_loi', ngay: null };
}

/** What the portal shows about the consents of one child. The caller has checked the child with `requireChild`. */
export async function readFamilyConsents(
  query: Query,
  hocVienId: number,
): Promise<ParentConsentPage> {
  const rows = await consentRows(query, hocVienId);
  return {
    phienBan: PHIEN_BAN_DONG_Y,
    canTreDongY: await childMustAgree(query, hocVienId),
    dieuKhoan: DIEU_KHOAN_DONG_Y,
    mucDich: CONSENT_PURPOSES.map((purpose) =>
      stateOf(
        purpose,
        rows.filter((row) => row.mucDich === purpose),
      ),
    ),
  };
}

/**
 * Withdraws every "yes" in force of the child for this purpose, whoever gave it. The rows stay; `lyDo` says why.
 * Every way of recording a "no" calls it, so that no older "yes" is left to come back into force later.
 * Returns how many rows were withdrawn.
 */
export async function withdrawEveryYes(
  query: Query,
  input: {
    readonly hocVienId: number;
    readonly mucDich: ConsentPurpose;
    readonly lyDo: string;
    readonly now: Date;
  },
): Promise<number> {
  return Number(
    (
      await query
        .updateTable('eduDongY')
        .set({ rutLaiLuc: input.now, lyDoRut: input.lyDo })
        .where('hocVienId', '=', input.hocVienId)
        .where('mucDich', '=', input.mucDich)
        .where('dongY', '=', true)
        .where('rutLaiLuc', 'is', null)
        .execute()
    ).updatedCount,
  );
}

/** A withdrawal made in the portal: either parent may take a consent back, and who did is kept in the reason. */
export async function withdrawFamilyConsent(
  query: Query,
  input: {
    readonly hocVienId: number;
    readonly phuHuynhId: number;
    readonly mucDich: ConsentPurpose;
    readonly now: Date;
  },
): Promise<number> {
  return withdrawEveryYes(query, {
    hocVienId: input.hocVienId,
    mucDich: input.mucDich,
    lyDo: `Phụ huynh rút lại trên cổng (ph:${input.phuHuynhId})`,
    now: input.now,
  });
}

/**
 * Stores the answer of a parent, with the current version of the wording. A "no" also withdraws any "yes" in force.
 * The same answer given again by the same parent adds nothing.
 */
export async function recordFamilyConsent(
  query: Query,
  input: {
    readonly hocVienId: number;
    readonly phuHuynhId: number;
    readonly mucDich: ConsentPurpose;
    readonly dongY: boolean;
    readonly treDongY: boolean;
    readonly now: Date;
  },
): Promise<void> {
  const current = standing(
    (await consentRows(query, input.hocVienId)).filter(
      (row) => row.mucDich === input.mucDich,
    ),
  );
  if (
    current &&
    current.kenh === PORTAL_CONSENT_CHANNEL &&
    Number(current.phuHuynhId) === input.phuHuynhId &&
    current.phienBanDieuKhoan === PHIEN_BAN_DONG_Y &&
    asBoolean(current.dongY) === input.dongY
  )
    return;
  if (!input.dongY) await withdrawFamilyConsent(query, input);
  await query
    .insertInto('eduDongY')
    .values({
      hocVienId: input.hocVienId,
      phuHuynhId: input.phuHuynhId,
      mucDich: input.mucDich,
      dongY: input.dongY,
      treDongY: input.treDongY,
      phienBanDieuKhoan: PHIEN_BAN_DONG_Y,
      thoiDiem: input.now,
      kenh: PORTAL_CONSENT_CHANNEL,
      nguoiGhiNhanId: `ph:${input.phuHuynhId}`,
      rutLaiLuc: null,
      lyDoRut: null,
    })
    .execute();
}
