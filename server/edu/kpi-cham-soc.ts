/**
 * The care KPIs (D2-13): one table, by the person who did the work and by branch, over a range of days (the last 8 weeks
 * when none is asked). A pure rule: the report reads the rows through the caller's own policies and hands them over, so
 * every definition is tested alone. All days are Vietnam days (`YYYY-MM-DD`).
 *
 * - `soDi`: outgoing talks (`chieu = di`) the person wrote in the range;
 * - `tiLeKetNoi`: of those that were calls or got an answer (a message still waiting, `da_nhan`, is neither), the share
 *   whose result is "talked" (`lien_lac_duoc`), as a percentage with one decimal;
 * - `lienHeTong` / `lienHeDungHan` / `tiLeSla`: the new prospects that came in during the range and whose deadline has
 *   passed (the end of the next day), credited to the person who made the FIRST outgoing call; "on time" is a first call
 *   on or before the deadline day. A prospect nobody called is counted against the branch under no person;
 * - `csat` / `csatSo`: the average satisfaction score (1 to 5) of the talks the person wrote, and how many carry one;
 * - `winBack`: students who left and came back in the range, credited to the person of the LAST outgoing talk about the
 *   student or one of the parents between the day of leaving and the day of returning, at most 60 days before it.
 */

export const KPI_DEFAULT_DAYS = 56;
export const KPI_MAX_DAYS = 366;
/** A talk counts towards a win-back only this many days before the student came back. */
export const WIN_BACK_CREDIT_DAYS = 60;

export interface KpiTalk {
  readonly id: number;
  readonly coSoId: number;
  readonly lienHeId: number | null;
  readonly phuHuynhId: number | null;
  readonly hocVienId: number | null;
  readonly chieu: string;
  readonly ketQua: string | null;
  readonly diemHaiLong: number | null;
  readonly ngay: string;
  readonly nguoiGhiId: string;
}

export interface KpiContact {
  readonly id: number;
  readonly coSoId: number;
  readonly ngayTao: string;
}

/** A student who left on `ngayNghi` and was studying (or waiting) again on `ngayQuayLai`. */
export interface KpiReturn {
  readonly hocVienId: number;
  readonly ngayNghi: string;
  readonly ngayQuayLai: string;
}

export interface KpiInput {
  readonly tuNgay: string;
  readonly denNgay: string;
  readonly talks: readonly KpiTalk[];
  /** Left out (`null`) when the caller may not read prospects. */
  readonly contacts: readonly KpiContact[] | null;
  /** Left out (`null`) when the caller may not read the status history or the parents. */
  readonly returns: readonly KpiReturn[] | null;
  readonly parentsOf: ReadonlyMap<number, readonly number[]>;
}

export interface KpiRow {
  readonly coSoId: number;
  /** The user id of the person, or `''` for what nobody did (prospects nobody called). */
  readonly nguoiId: string;
  readonly soDi: number;
  readonly tiLeKetNoi: number | null;
  readonly lienHeTong: number | null;
  readonly lienHeDungHan: number | null;
  readonly tiLeSla: number | null;
  readonly csat: number | null;
  readonly csatSo: number;
  readonly winBack: number | null;
}

const DAY_MS = 86_400_000;
export const addDay = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10);

const percent = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 10;

interface Cell {
  soDi: number;
  ketNoi: number;
  daNhan: number;
  tong: number;
  dungHan: number;
  diem: number;
  csatSo: number;
  winBack: number;
}

export function computeCareKpi(input: KpiInput, today: string): KpiRow[] {
  const cells = new Map<string, Cell & { coSoId: number; nguoiId: string }>();
  const cellOf = (coSoId: number, nguoiId: string) => {
    const key = `${coSoId}|${nguoiId}`;
    let cell = cells.get(key);
    if (!cell) {
      cell = {
        coSoId,
        nguoiId,
        soDi: 0,
        ketNoi: 0,
        daNhan: 0,
        tong: 0,
        dungHan: 0,
        diem: 0,
        csatSo: 0,
        winBack: 0,
      };
      cells.set(key, cell);
    }
    return cell;
  };
  const inRange = (day: string): boolean =>
    day >= input.tuNgay && day <= input.denNgay;

  for (const talk of input.talks) {
    if (!inRange(talk.ngay)) continue;
    const cell = cellOf(talk.coSoId, talk.nguoiGhiId);
    if (talk.chieu === 'di') {
      cell.soDi += 1;
      if (talk.ketQua === 'lien_lac_duoc') cell.ketNoi += 1;
      if (talk.ketQua === 'da_nhan') cell.daNhan += 1;
    }
    if (talk.diemHaiLong != null) {
      cell.diem += talk.diemHaiLong;
      cell.csatSo += 1;
    }
  }

  if (input.contacts) {
    // The first outgoing call of each prospect, whenever it was written.
    const first = new Map<number, KpiTalk>();
    for (const talk of input.talks) {
      if (talk.chieu !== 'di' || talk.lienHeId == null) continue;
      const seen = first.get(talk.lienHeId);
      if (
        !seen ||
        talk.ngay < seen.ngay ||
        (talk.ngay === seen.ngay && talk.id < seen.id)
      )
        first.set(talk.lienHeId, talk);
    }
    for (const contact of input.contacts) {
      if (!inRange(contact.ngayTao)) continue;
      const due = addDay(contact.ngayTao, 1);
      // Only a prospect whose deadline has passed can be judged.
      if (due >= today) continue;
      const call = first.get(contact.id);
      const cell = cellOf(contact.coSoId, call ? call.nguoiGhiId : '');
      cell.tong += 1;
      if (call && call.ngay <= due) cell.dungHan += 1;
    }
  }

  if (input.returns) {
    for (const back of input.returns) {
      if (!inRange(back.ngayQuayLai)) continue;
      const parents = new Set(input.parentsOf.get(back.hocVienId) ?? []);
      const earliest = addDay(back.ngayQuayLai, -WIN_BACK_CREDIT_DAYS);
      let credit: KpiTalk | undefined;
      for (const talk of input.talks) {
        if (talk.chieu !== 'di') continue;
        const about =
          talk.hocVienId === back.hocVienId ||
          (talk.phuHuynhId != null && parents.has(talk.phuHuynhId));
        if (!about) continue;
        if (talk.ngay < back.ngayNghi || talk.ngay > back.ngayQuayLai) continue;
        if (talk.ngay < earliest) continue;
        if (
          !credit ||
          talk.ngay > credit.ngay ||
          (talk.ngay === credit.ngay && talk.id > credit.id)
        )
          credit = talk;
      }
      if (credit) cellOf(credit.coSoId, credit.nguoiGhiId).winBack += 1;
    }
  }

  return [...cells.values()]
    .map((cell) => ({
      coSoId: cell.coSoId,
      nguoiId: cell.nguoiId,
      soDi: cell.soDi,
      tiLeKetNoi: percent(cell.ketNoi, cell.soDi - cell.daNhan),
      lienHeTong: input.contacts ? cell.tong : null,
      lienHeDungHan: input.contacts ? cell.dungHan : null,
      tiLeSla: input.contacts ? percent(cell.dungHan, cell.tong) : null,
      csat:
        cell.csatSo === 0
          ? null
          : Math.round((cell.diem / cell.csatSo) * 10) / 10,
      csatSo: cell.csatSo,
      winBack: input.returns ? cell.winBack : null,
    }))
    .sort(
      (a, b) =>
        a.coSoId - b.coSoId ||
        // The row of what nobody did goes last in its branch.
        Number(a.nguoiId === '') - Number(b.nguoiId === '') ||
        a.nguoiId.localeCompare(b.nguoiId),
    );
}
