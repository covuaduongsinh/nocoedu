import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import { debtsOf } from './cong-no.js';
import { asText } from './names.js';
import { readAllRows } from './read-all.js';
import { addDays } from './thu-dot.js';

/** The "Hôm nay" page and the list remind from this many days before the deadline of the second instalment. */
const REMIND_DAYS = 2;

export interface WaitingForty {
  readonly pack: Record<string, unknown>;
  readonly conNo: number;
  /** The deadline of the second instalment, `YYYY-MM-DD`. */
  readonly han: string;
  readonly quaHan: boolean;
  readonly sapDenHan: boolean;
}

/**
 * The 40-session packages still waiting for their second instalment, among those the policy lets the caller see, the
 * oldest deadline first. Paid up before the deadline or after it, a package stays a 40 and is not listed.
 */
export async function waitingForties(
  database: DatabaseManager,
  packagePolicy: RepositoryPolicy,
  today: string,
): Promise<readonly WaitingForty[]> {
  const connection = database.connection();
  const waiting = await connection.query
    .selectFrom('eduGoiHoc')
    .select(['id', 'hanNopDot2'])
    .where('hanNopDot2', 'is not', null)
    .where('chuyenGoi20Luc', 'is', null)
    .where('trangThai', '=', 'hieu_luc')
    .execute();
  if (waiting.length === 0) return [];
  const dueOf = new Map(
    waiting.map((row) => [Number(row.id), asText(row.hanNopDot2)]),
  );
  const packages = (
    await readAllRows(database, 'eduGoiHoc', packagePolicy, undefined, 20000)
  ).filter((pack) => dueOf.has(Number(pack.id)));
  const debts = await debtsOf(
    connection,
    packages.map((pack) => ({
      id: Number(pack.id),
      thanhTien: Number(pack.thanhTien || 0),
    })),
  );
  const soon = addDays(today, REMIND_DAYS);
  return packages
    .map((pack) => {
      const han = dueOf.get(Number(pack.id)) ?? '';
      return {
        pack,
        conNo: debts.get(Number(pack.id))?.conNo ?? 0,
        han,
        quaHan: han < today,
        sapDenHan: han >= today && han <= soon,
      };
    })
    .filter((entry) => entry.conNo > 0)
    .sort(
      (a, b) =>
        a.han.localeCompare(b.han) || Number(a.pack.id) - Number(b.pack.id),
    );
}
