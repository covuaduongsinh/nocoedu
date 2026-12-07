import type { DatabaseManager } from '@nocobase/db';

type Query = ReturnType<DatabaseManager['connection']>['query'];

/** Whether a day is a holiday for a branch: its own holidays and those of the whole center. */
export async function isHoliday(
  query: Query,
  ngay: string,
  coSoId: number,
): Promise<boolean> {
  const rows = await query
    .selectFrom('eduNgayNghi')
    .select('coSoId')
    .where('trangThai', '=', 'hieu_luc')
    .where('tuNgay', '<=', ngay)
    .where('denNgay', '>=', ngay)
    .execute();
  return rows.some(
    (row) => row.coSoId === null || Number(row.coSoId) === coSoId,
  );
}
