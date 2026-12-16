import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';

import {
  HOC_THU_BOOKED,
  LY_DO_KHONG_CHOT_TEN,
  type LyDoKhongChot,
} from '../../shared/edu-hoc-thu.js';
import type { EduReport, ReportInputType } from './bao-cao.js';
import { readArrivals } from './hoc-thu.js';
import { asText } from './names.js';
import { chunksOf, readAllRows } from './read-all.js';
import { addDays, todayVn } from './so-du.js';

/**
 * The admissions funnel (D2-02b): `pheuTuyenSinh` of `/baoCao/xem`, gated by `edu.tuyenSinh` `view`, so a branch
 * manager counts only their branches. A contact belongs to the month it arrived and to its source; every later step is
 * counted on that same row, so the steps of a row can be divided by each other. No name or phone is in the report.
 */
export interface FunnelContact {
  readonly thang: string;
  readonly coSoId: number;
  readonly kenh: string;
  /** Somebody has answered: a logged talk, or the contact is no longer `moi`. */
  readonly daLienHe: boolean;
  readonly daHen: boolean;
  readonly daDen: boolean;
  readonly dangKy: boolean;
  readonly khongChot: boolean;
  readonly lyDo: string | null;
}

export interface FunnelRow {
  thang: string;
  coSoId: number;
  kenh: string;
  moi: number;
  daLienHe: number;
  daHen: number;
  daDen: number;
  dangKy: number;
  /** Enrolled among those who came to try, in percent; `null` when nobody came. */
  tiLeHocThu: number | null;
  khongChot: number;
  lyDo: string;
}

type Query = ReturnType<DatabaseManager['connection']>['query'];

const reasonName = (code: string): string =>
  LY_DO_KHONG_CHOT_TEN[code as LyDoKhongChot] ?? code;

/** Groups the contacts by month, branch and source. Pure. */
export function computeFunnel(contacts: readonly FunnelContact[]): FunnelRow[] {
  const groups = new Map<string, FunnelContact[]>();
  for (const contact of contacts) {
    const key = JSON.stringify([contact.thang, contact.coSoId, contact.kenh]);
    const list = groups.get(key) ?? [];
    list.push(contact);
    groups.set(key, list);
  }
  return [...groups.values()].map((list) => {
    const first = list[0];
    const count = (test: (item: FunnelContact) => boolean) =>
      list.filter(test).length;
    const came = count((item) => item.daDen);
    const reasons = new Map<string, number>();
    for (const item of list) {
      if (!item.khongChot || !item.lyDo) continue;
      reasons.set(item.lyDo, (reasons.get(item.lyDo) ?? 0) + 1);
    }
    return {
      thang: first.thang,
      coSoId: first.coSoId,
      kenh: first.kenh,
      moi: list.length,
      daLienHe: count((item) => item.daLienHe),
      daHen: count((item) => item.daHen),
      daDen: came,
      dangKy: count((item) => item.dangKy),
      tiLeHocThu: came
        ? Math.round((count((item) => item.daDen && item.dangKy) * 100) / came)
        : null,
      khongChot: count((item) => item.khongChot),
      lyDo: [...reasons]
        .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
        .map(([code, n]) => `${reasonName(code)}: ${n}`)
        .join('; '),
    };
  });
}

/** The steps each contact reached, read for these ids: who has been talked to, the reasons, the trials booked and come. */
export async function readContactSteps(
  query: Query,
  ids: readonly number[],
): Promise<{
  talked: Set<number>;
  extra: Map<number, string | null>;
  booked: Set<number>;
  came: Set<number>;
}> {
  const talked = new Set<number>();
  const extra = new Map<number, string | null>();
  const trials: {
    id: number;
    hocVienId: number;
    lopId: number;
    ngay: string;
    lienHeId: number;
  }[] = [];
  for (const part of chunksOf(ids, 400)) {
    const talks = await query
      .selectFrom('eduTuongTac')
      .select('lienHeId')
      .where('lienHeId', 'in', part)
      .execute();
    for (const talk of talks) talked.add(Number(talk.lienHeId));
    const reasons = await query
      .selectFrom('eduLienHe')
      .select(['id', 'lyDoKhongChot'])
      .where('id', 'in', part)
      .execute();
    for (const row of reasons)
      extra.set(
        Number(row.id),
        row.lyDoKhongChot ? asText(row.lyDoKhongChot) : null,
      );
    const booked = await query
      .selectFrom('eduHocThu')
      .select(['id', 'hocVienId', 'lopId', 'ngay', 'lienHeId'])
      .where('lienHeId', 'in', part)
      .where('trangThai', '=', HOC_THU_BOOKED)
      .execute();
    for (const row of booked)
      trials.push({
        id: Number(row.id),
        hocVienId: Number(row.hocVienId),
        lopId: Number(row.lopId),
        ngay: asText(row.ngay),
        lienHeId: Number(row.lienHeId),
      });
  }
  const arrivals = new Map<number, string>();
  for (const part of chunksOf(trials, 400))
    for (const [id, value] of await readArrivals(query, part))
      arrivals.set(id, value);
  const booked = new Set(trials.map((trial) => trial.lienHeId));
  const came = new Set(
    trials
      .filter((trial) => arrivals.get(trial.id) === 'da_den')
      .map((trial) => trial.lienHeId),
  );

  return { talked, extra, booked, came };
}

export async function funnelReport(
  database: DatabaseManager,
  input: ReportInputType,
  contactPolicy: RepositoryPolicy,
): Promise<EduReport> {
  const today = todayVn();
  const to = input.denThang ?? today.slice(0, 7);
  const from = input.tuThang ?? addDays(today, -150).slice(0, 7);
  const query = database.connection().query;

  const all = await readAllRows(database, 'eduLienHe', contactPolicy);
  const contacts = all.filter((row) => {
    const month = asText(row.ngayTao).slice(0, 7);
    if (month < from || month > to) return false;
    return !input.coSoId || Number(row.coSoId) === input.coSoId;
  });
  const ids = contacts.map((row) => Number(row.id));

  const { talked, extra, booked, came } = await readContactSteps(query, ids);
  const rows = computeFunnel(
    contacts.map((row) => {
      const id = Number(row.id);
      const status = asText(row.trangThai);
      return {
        thang: asText(row.ngayTao).slice(0, 7),
        coSoId: Number(row.coSoId),
        kenh: asText(row.nguon ?? '') || asText(row.kenh ?? '') || 'Chưa rõ',
        daLienHe: status !== 'moi' || talked.has(id),
        daHen: booked.has(id),
        daDen: came.has(id),
        dangKy: status === 'da_chot',
        khongChot: status === 'khong_chot',
        lyDo: extra.get(id) ?? null,
      };
    }),
  );
  const names = new Map<number, string>();
  const branchIds = [...new Set(rows.map((row) => row.coSoId))];
  if (branchIds.length > 0) {
    const branches = await query
      .selectFrom('eduCoSo')
      .select(['id', 'ten'])
      .where('id', 'in', branchIds)
      .execute();
    for (const branch of branches)
      names.set(Number(branch.id), asText(branch.ten));
  }

  return {
    columns: [
      { key: 'thang', label: 'Tháng' },
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'kenh', label: 'Kênh' },
      { key: 'moi', label: 'Liên hệ mới' },
      { key: 'daLienHe', label: 'Đã liên hệ' },
      { key: 'daHen', label: 'Hẹn học thử' },
      { key: 'daDen', label: 'Đến học thử' },
      { key: 'dangKy', label: 'Đăng ký' },
      { key: 'tiLeHocThu', label: 'Học thử → đăng ký (%)' },
      { key: 'khongChot', label: 'Không chốt' },
      { key: 'lyDo', label: 'Lý do không chốt' },
    ],
    rows: rows
      .map(({ coSoId, ...row }) => ({
        ...row,
        coSo: names.get(coSoId) ?? '',
      }))
      .sort((a, b) =>
        `${b.thang}|${a.coSo}|${a.kenh}`.localeCompare(
          `${a.thang}|${b.coSo}|${b.kenh}`,
          'vi',
        ),
      ),
  };
}
