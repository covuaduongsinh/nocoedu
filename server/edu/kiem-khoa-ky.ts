import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { PRESENT_STATUSES } from './so-du.js';
import { substitutesOf, tierBookFor } from './thu-lao-ba-bac.js';
import { lastDayOf, type RateRole } from './thu-lao-moc.js';

/**
 * What must be right before a pay period is closed (V-02): closing freezes the work of the month, so a session that was
 * never taken, or has nobody to pay, would be lost for good.
 *
 * Blocking, whatever the reason given: the month has not ended; a session of the month was neither taken, postponed nor
 * cancelled (holidays aside); a session was taken and has no coach. May be skipped with a written reason: a coach with
 * no profile, and an assistant with no rate (a rate of 0 typed in is a rate). Warnings only: a session nobody attended,
 * and a coach whose rate is 0. A rate is the one in force on the day of each session (E-05: the latest milestone of
 * `eduThuLaoMoc` not after it, else the profile), exactly as the pay is worked out, after the rate of the session and
 * of its class (E-06): an assistant paid by one of those has a rate, and a 0 written there on purpose is no warning.
 */
type Query = ReturnType<DatabaseManager['connection']>['query'];

/** The least a reason for skipping may be. */
export const SKIP_REASON_MIN = 10;

/** A session in one of these states needs nothing more. */
const SETTLED = ['da_diem_danh', 'hoan', 'huy'];

export interface SessionRef {
  readonly id: number;
  readonly lop: string;
  readonly ngay: string;
  readonly gioBatDau: string;
}

export interface CoachRef {
  readonly userId: string;
  readonly ten: string;
  readonly soBuoi: number;
}

export interface CloseCheck {
  readonly chuaHetThang: boolean;
  readonly chuaDiemDanh: readonly SessionRef[];
  readonly thieuHlv: readonly SessionRef[];
  readonly thieuHoSo: readonly CoachRef[];
  readonly thieuMucTroGiang: readonly CoachRef[];
  readonly khongAiDen: readonly SessionRef[];
  readonly mucBangKhong: readonly CoachRef[];
}

interface Session extends SessionRef {
  readonly lopId: number | null;
  readonly coSoId: number;
  readonly hlvId: string | null;
  readonly trangThai: string;
}

async function sessionsBetween(
  q: Query,
  tuNgay: string,
  denNgay: string,
): Promise<readonly Session[]> {
  const rows = await q
    .selectFrom('eduBuoiHoc')
    .select(['id', 'lopId', 'ngay', 'gioBatDau', 'hlvId', 'trangThai'])
    .where('ngay', '>=', tuNgay)
    .where('ngay', '<=', denNgay)
    .orderBy('ngay')
    .orderBy('gioBatDau')
    .execute();
  if (!rows.length) return [];
  const classes = await q
    .selectFrom('eduLop')
    .select(['id', 'ten', 'coSoId'])
    .where('id', 'in', [...new Set(rows.map((row) => Number(row.lopId)))])
    .execute();
  const classOf = new Map(classes.map((row) => [Number(row.id), row]));
  return rows.map((row) => {
    const lop = classOf.get(Number(row.lopId));
    return {
      id: Number(row.id),
      lop: asText(lop?.ten),
      lopId: row.lopId == null ? null : Number(row.lopId),
      coSoId: Number(lop?.coSoId),
      ngay: asText(row.ngay).slice(0, 10),
      gioBatDau: asText(row.gioBatDau),
      hlvId: row.hlvId == null ? null : asText(row.hlvId),
      trangThai: asText(row.trangThai),
    };
  });
}

const ref = ({ id, lop, ngay, gioBatDau }: Session): SessionRef => ({
  id,
  lop,
  ngay,
  gioBatDau,
});

/** The sessions of the days given that nobody took, postponed or cancelled, holidays aside. */
export async function forgottenSessions(
  q: Query,
  tuNgay: string,
  denNgay: string,
): Promise<readonly SessionRef[]> {
  const open = (await sessionsBetween(q, tuNgay, denNgay)).filter(
    (row) => !SETTLED.includes(row.trangThai),
  );
  if (!open.length) return [];
  const holidays = await q
    .selectFrom('eduNgayNghi')
    .select(['coSoId', 'tuNgay', 'denNgay'])
    .where('trangThai', '=', 'hieu_luc')
    .where('tuNgay', '<=', denNgay)
    .where('denNgay', '>=', tuNgay)
    .execute();
  return open
    .filter(
      (session) =>
        !holidays.some(
          (day) =>
            asText(day.tuNgay).slice(0, 10) <= session.ngay &&
            asText(day.denNgay).slice(0, 10) >= session.ngay &&
            (day.coSoId === null || Number(day.coSoId) === session.coSoId),
        ),
    )
    .map(ref);
}

/** Everything the screen lists before closing the month, and the server checks again while closing it. */
export async function checkBeforeClosing(
  q: Query,
  thang: string,
  today: string,
): Promise<CloseCheck> {
  const first = `${thang}-01`;
  const last = lastDayOf(thang);
  const sessions = await sessionsBetween(q, first, last);
  const taken = sessions.filter((row) => row.trangThai === 'da_diem_danh');
  const takenIds = new Set(taken.map((row) => row.id));
  const others = (
    await q
      .selectFrom('eduBuoiHocGiaoVien')
      .select(['buoiHocId', 'userId', 'vaiTro'])
      .where('ngay', '>=', first)
      .where('ngay', '<=', last)
      .execute()
  ).filter((row) => takenIds.has(Number(row.buoiHocId)));
  const withMain = new Set(
    others
      .filter((row) => row.vaiTro === 'chinh')
      .map((row) => Number(row.buoiHocId)),
  );

  // Who taught or assisted, in how many sessions, counted once per session.
  const taught = new Map<string, Set<number>>();
  const assisted = new Map<string, Set<number>>();
  const add = (map: Map<string, Set<number>>, userId: string, id: number) =>
    map.set(userId, (map.get(userId) ?? new Set<number>()).add(id));
  for (const row of taken) if (row.hlvId) add(taught, row.hlvId, row.id);
  for (const row of others)
    add(
      row.vaiTro === 'tro_giang' ? assisted : taught,
      asText(row.userId),
      Number(row.buoiHocId),
    );
  const ids = [...new Set([...taught.keys(), ...assisted.keys()])];
  const profiles = ids.length
    ? await q
        .selectFrom('eduHoSoGv')
        .select(['userId', 'tenVietTat', 'thuLaoMotBuoi', 'thuLaoTroGiang'])
        .where('userId', 'in', ids)
        .execute()
    : [];
  const users = ids.length
    ? await q
        .selectFrom('user')
        .select(['id', 'name'])
        .where('id', 'in', ids)
        .execute()
    : [];
  const profileOf = new Map(profiles.map((p) => [asText(p.userId), p]));
  // A substitute of a class whose switch is on may be paid its main coach's class rate (E-06 PR2), so that coach's
  // class milestones are read too.
  const substitutes = await substitutesOf(q, taken);
  const book = await tierBookFor(q, [...takenIds], last, [
    ...new Set([...ids, ...substitutes.values()]),
  ]);
  const sessionOf = new Map(taken.map((row) => [row.id, row]));
  // The rates of the sessions of a coach in a role, each on its own day; only for a coach with a profile.
  const ratesOf = (
    userId: string,
    vaiTro: RateRole,
    sessionIds: Set<number>,
  ) => {
    const profile = profileOf.get(userId);
    if (!profile) return [];
    const rates = {
      thuLaoMotBuoi: Number(profile.thuLaoMotBuoi),
      thuLaoTroGiang:
        profile.thuLaoTroGiang == null ? null : Number(profile.thuLaoTroGiang),
    };
    return [...sessionIds].map((id) =>
      book.priceOf(
        {
          userId,
          vaiTro,
          buoiHocId: id,
          lopId: sessionOf.get(id)?.lopId ?? null,
          ngay: sessionOf.get(id)?.ngay ?? '',
          // Only the teacher of the session can be its substitute.
          hlvLop:
            vaiTro === 'chinh' && sessionOf.get(id)?.hlvId === userId
              ? substitutes.get(id)
              : undefined,
        },
        rates,
      ),
    );
  };
  const nameOf = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
  const coach = (userId: string, soBuoi: number): CoachRef => ({
    userId,
    ten:
      asText(profileOf.get(userId)?.tenVietTat) || (nameOf.get(userId) ?? ''),
    soBuoi,
  });

  const marks = takenIds.size
    ? await q
        .selectFrom('eduDiemDanh')
        .select(['buoiHocId', 'trangThai'])
        .where('buoiHocId', 'in', [...takenIds])
        .execute()
    : [];
  const attended = new Set(
    marks
      .filter((mark) =>
        (PRESENT_STATUSES as readonly string[]).includes(
          asText(mark.trangThai),
        ),
      )
      .map((mark) => Number(mark.buoiHocId)),
  );

  return {
    chuaHetThang: today <= last,
    chuaDiemDanh: await forgottenSessions(q, first, last),
    thieuHlv: taken
      .filter((row) => !row.hlvId && !withMain.has(row.id))
      .map(ref),
    thieuHoSo: ids
      .filter((userId) => !profileOf.has(userId))
      .map((userId) =>
        coach(
          userId,
          new Set([
            ...(taught.get(userId) ?? []),
            ...(assisted.get(userId) ?? []),
          ]).size,
        ),
      ),
    thieuMucTroGiang: [...assisted]
      .filter(([userId, sessionIds]) =>
        ratesOf(userId, 'tro_giang', sessionIds).some(
          (rate) => rate.donGia == null,
        ),
      )
      .map(([userId, sessionIds]) => coach(userId, sessionIds.size)),
    khongAiDen: taken.filter((row) => !attended.has(row.id)).map(ref),
    mucBangKhong: [...taught]
      .filter(([userId, sessionIds]) =>
        ratesOf(userId, 'chinh', sessionIds).some(
          (rate) => rate.donGia === 0 && rate.bac === 'hoSo',
        ),
      )
      .map(([userId, sessionIds]) => coach(userId, sessionIds.size)),
  };
}
