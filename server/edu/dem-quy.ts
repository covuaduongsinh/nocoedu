import type { DatabaseConnection } from '@nocobase/db';

import { asText } from './names.js';
import { addDays } from './so-du.js';

/** When a cash fund is due to be counted again (V-19). */
export const COUNT_EVERY_DAYS = 7;

/** Never counted: the 7 days run from the day the fund was opened. */
export const countOverdue = (since: string, today: string): boolean =>
  addDays(since, COUNT_EVERY_DAYS) < today;

/** The ids of the open cash funds not counted for more than 7 days. */
export async function overdueCashFunds(
  q: DatabaseConnection['query'],
  today: string,
): Promise<number[]> {
  const funds = await q
    .selectFrom('eduQuy')
    .select(['id', 'ngayBatDau'])
    .where('loai', '=', 'tien_mat')
    .where('trangThai', '=', 'hoat_dong')
    .execute();
  const counts = await q
    .selectFrom('eduDemQuy')
    .select(['quyId'])
    .select((eb) => [eb.fn.max('ngay').as('ngay')])
    .groupBy(['quyId'])
    .execute();
  const last = new Map(
    counts.map((row) => [Number(row.quyId), asText(row.ngay)]),
  );
  return funds
    .filter((fund) =>
      countOverdue(last.get(Number(fund.id)) ?? asText(fund.ngayBatDau), today),
    )
    .map((fund) => Number(fund.id));
}
