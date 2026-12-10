import type { DatabaseManager } from '@nocobase/db';

import { HOC_THU_BOOKED, type HocThuDen } from '../../shared/edu-hoc-thu.js';
import { asText } from './names.js';
import { addDays, isPresentStatus } from './so-du.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** A child who never enrolled keeps his name this long after the last trial lesson (decision 19). */
export const HOC_THU_ANONYMISE_DAYS = 365;

/** Came when any register of that day and class marks him present; absent when one marks him and none does. */
export function arrivalOf(statuses: readonly string[]): HocThuDen {
  if (statuses.some(isPresentStatus)) return 'da_den';
  return statuses.length > 0 ? 'vang' : 'chua_diem_danh';
}

/** The last trial day that is old enough to hide the name on `today`: trials before it are past the year. */
export const anonymiseBefore = (today: string): string =>
  addDays(today, -HOC_THU_ANONYMISE_DAYS);

/**
 * Whether each trial lesson was attended, keyed by trial id. Reads the registers of the students for the days and the
 * classes of the trials; the caller has already checked that it may see these trials.
 */
export async function readArrivals(
  query: Query,
  trials: readonly {
    id: number;
    hocVienId: number;
    lopId: number;
    ngay: string;
  }[],
): Promise<Map<number, HocThuDen>> {
  const result = new Map<number, HocThuDen>();
  if (trials.length === 0) return result;
  const marks = await query
    .selectFrom('eduDiemDanh as mark')
    .innerJoin('eduBuoiHoc as session', 'session.id', 'mark.buoiHocId')
    .select([
      'mark.hocVienId as hocVienId',
      'mark.trangThai as trangThai',
      'session.ngay as ngay',
      'session.lopId as lopId',
    ])
    .where('mark.hocVienId', 'in', [
      ...new Set(trials.map((trial) => trial.hocVienId)),
    ])
    .where('session.ngay', 'in', [
      ...new Set(trials.map((trial) => trial.ngay)),
    ])
    .execute();
  const byKey = new Map<string, string[]>();
  for (const mark of marks) {
    const key = `${Number(mark.hocVienId)}|${asText(mark.ngay)}|${Number(mark.lopId)}`;
    byKey.set(key, [...(byKey.get(key) ?? []), asText(mark.trangThai)]);
  }
  for (const trial of trials) {
    result.set(
      trial.id,
      arrivalOf(
        byKey.get(`${trial.hocVienId}|${trial.ngay}|${trial.lopId}`) ?? [],
      ),
    );
  }
  return result;
}

/** The students who have a booked trial lesson in this class on this day. */
export async function trialStudentIds(
  query: Query,
  lopId: number,
  ngay: string,
): Promise<number[]> {
  const rows = await query
    .selectFrom('eduHocThu')
    .select('hocVienId')
    .where('lopId', '=', lopId)
    .where('ngay', '=', ngay)
    .where('trangThai', '=', HOC_THU_BOOKED)
    .execute();
  return rows.map((row) => Number(row.hocVienId));
}
