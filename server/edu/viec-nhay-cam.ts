import type { DatabaseManager } from '@nocobase/db';

import type { EduReport } from './bao-cao.js';
import { asText } from './names.js';
import { todayVn } from './so-du.js';

/**
 * Sensitive actions of the last 30 days, in one list for the administrator (V-20): what was cancelled, reopened or
 * waved through, who did it and the reason they gave. Read from the records those actions leave; nothing new is stored.
 *
 * A month closed again after a reopening still shows the reopening of a pay period (its row keeps who and why); a cash
 * book month closed again clears them, so only months still open show.
 */
export const SENSITIVE_DAYS = 30;
const LIMIT = 300;

export interface SensitiveAction {
  readonly ma:
    | 'huyThanhToan'
    | 'huyGoi'
    | 'huyPhatSach'
    | 'huyPhieuQuy'
    | 'huyChiLuong'
    | 'moKyLuong'
    | 'boQuaCanhBao'
    | 'moThangQuy'
    | 'lechQuy'
    | 'suaDiemDanh';
  readonly luc: number;
  readonly userId: string;
  readonly doiTuong: string;
  readonly soTien: number | null;
  readonly lyDo: string;
}

const NAMES: Record<SensitiveAction['ma'], string> = {
  huyThanhToan: 'Hủy khoản thu học phí',
  huyGoi: 'Hủy gói học',
  huyPhatSach: 'Hủy lần phát sách',
  huyPhieuQuy: 'Hủy phiếu sổ quỹ',
  huyChiLuong: 'Hủy chi lương',
  moKyLuong: 'Mở lại kỳ lương',
  boQuaCanhBao: 'Khóa kỳ lương bỏ qua cảnh báo',
  moThangQuy: 'Mở khóa tháng sổ quỹ',
  lechQuy: 'Đếm quỹ bị lệch',
  suaDiemDanh: 'Sửa điểm danh đã lưu (số dòng)',
};

const timeOf = (value: unknown): number =>
  value instanceof Date
    ? value.getTime()
    : typeof value === 'number'
      ? value
      : Date.parse(String(value));

const vnTime = (time: number): string =>
  new Date(time + 7 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ');

export async function sensitiveActions(
  database: DatabaseManager,
  now: Date = new Date(),
): Promise<SensitiveAction[]> {
  const q = database.connection().query;
  const since = now.getTime() - SENSITIVE_DAYS * 86_400_000;
  const found: SensitiveAction[] = [];
  const add = (
    ma: SensitiveAction['ma'],
    at: unknown,
    userId: unknown,
    doiTuong: string,
    soTien: unknown,
    lyDo: unknown,
  ) => {
    const luc = timeOf(at);
    if (!(luc >= since)) return;
    found.push({
      ma,
      luc,
      userId: asText(userId),
      doiTuong,
      soTien: soTien == null ? null : Number(soTien),
      lyDo: lyDo == null ? '' : asText(lyDo),
    });
  };

  for (const row of await q
    .selectFrom('eduThanhToan')
    .select(['id', 'soPhieu', 'soTien', 'lyDoHuy', 'huyBoiId', 'huyLuc'])
    .where('trangThai', '=', 'da_huy')
    .execute())
    add(
      'huyThanhToan',
      row.huyLuc,
      row.huyBoiId,
      asText(row.soPhieu) || `#${Number(row.id)}`,
      row.soTien,
      row.lyDoHuy,
    );
  for (const row of await q
    .selectFrom('eduGoiHoc')
    .select(['id', 'thanhTien', 'lyDoHuy', 'huyBoiId', 'huyLuc'])
    .where('huyLuc', 'is not', null)
    .execute())
    add(
      'huyGoi',
      row.huyLuc,
      row.huyBoiId,
      `#${Number(row.id)}`,
      row.thanhTien,
      row.lyDoHuy,
    );
  for (const row of await q
    .selectFrom('eduPhatSach')
    .select(['id', 'tienSach', 'lyDoHuy', 'huyBoiId', 'huyLuc'])
    .where('trangThai', '=', 'da_huy')
    .execute())
    add(
      'huyPhatSach',
      row.huyLuc,
      row.huyBoiId,
      `#${Number(row.id)}`,
      row.tienSach,
      row.lyDoHuy,
    );
  for (const row of await q
    .selectFrom('eduSoQuy')
    .select(['soChungTu', 'soTien', 'lyDoHuy', 'huyBoiId', 'huyLuc'])
    .where('trangThai', '=', 'da_huy')
    .execute())
    add(
      'huyPhieuQuy',
      row.huyLuc,
      row.huyBoiId,
      asText(row.soChungTu),
      row.soTien,
      row.lyDoHuy,
    );
  const periods = await q
    .selectFrom('eduKyLuong')
    .select([
      'id',
      'thang',
      'khoaBoiId',
      'khoaLuc',
      'lyDoBoQua',
      'moBoiId',
      'moLuc',
      'lyDoMo',
    ])
    .execute();
  const monthOfPeriod = new Map(
    periods.map((p) => [Number(p.id), asText(p.thang)]),
  );
  for (const p of periods) {
    if (p.moBoiId)
      add(
        'moKyLuong',
        // Closed again since: the row no longer says when it was opened, so the closing time stands in.
        p.moLuc ?? p.khoaLuc,
        p.moBoiId,
        asText(p.thang),
        null,
        p.lyDoMo,
      );
    if (p.lyDoBoQua)
      add(
        'boQuaCanhBao',
        p.khoaLuc,
        p.khoaBoiId,
        asText(p.thang),
        null,
        p.lyDoBoQua,
      );
  }
  for (const row of await q
    .selectFrom('eduChiLuong')
    .select(['kyLuongId', 'soTien', 'lyDoHuy', 'huyBoiId', 'huyLuc'])
    .where('trangThai', '=', 'da_huy')
    .execute())
    add(
      'huyChiLuong',
      row.huyLuc,
      row.huyBoiId,
      monthOfPeriod.get(Number(row.kyLuongId)) ?? '',
      row.soTien,
      row.lyDoHuy,
    );
  for (const row of await q
    .selectFrom('eduKhoaThang')
    .select(['thang', 'moBoiId', 'moLuc', 'lyDoMo'])
    .where('moLuc', 'is not', null)
    .execute())
    add(
      'moThangQuy',
      row.moLuc,
      row.moBoiId,
      asText(row.thang),
      null,
      row.lyDoMo,
    );
  for (const row of await q
    .selectFrom('eduDemQuy')
    .innerJoin('eduQuy', 'eduQuy.id', 'eduDemQuy.quyId')
    .select([
      'eduQuy.ten as ten',
      'eduDemQuy.lech as lech',
      'eduDemQuy.lyDo as lyDo',
      'eduDemQuy.nguoiDemId as nguoiDemId',
      'eduDemQuy.createdAt as createdAt',
    ])
    .where('eduDemQuy.lech', '!=', 0)
    .execute())
    add(
      'lechQuy',
      row.createdAt,
      row.nguoiDemId,
      asText(row.ten),
      row.lech,
      row.lyDo,
    );
  // Corrections of attendance are many and small: one line per person per day, with how many rows.
  const edits = new Map<
    string,
    { userId: string; luc: number; count: number }
  >();
  for (const row of await q
    .selectFrom('eduDiemDanhNhatKy')
    .select(['nguoiSuaId', 'luc'])
    .where('luc', '>=', new Date(since).toISOString())
    .execute()) {
    const luc = Date.parse(asText(row.luc));
    const userId = asText(row.nguoiSuaId);
    const key = `${userId}|${todayVn(new Date(luc))}`;
    const entry = edits.get(key) ?? { userId, luc, count: 0 };
    entry.count += 1;
    entry.luc = Math.max(entry.luc, luc);
    edits.set(key, entry);
  }
  for (const entry of edits.values())
    add('suaDiemDanh', entry.luc, entry.userId, String(entry.count), null, '');
  return found.sort((a, b) => b.luc - a.luc).slice(0, LIMIT);
}

export async function sensitiveReport(
  database: DatabaseManager,
): Promise<EduReport> {
  const actions = await sensitiveActions(database);
  const ids = [...new Set(actions.map((a) => a.userId).filter(Boolean))];
  const users = ids.length
    ? await database
        .connection()
        .query.selectFrom('user')
        .select(['id', 'name'])
        .where('id', 'in', ids)
        .execute()
    : [];
  const names = new Map(users.map((u) => [asText(u.id), asText(u.name)]));
  return {
    columns: [
      { key: 'luc', label: 'Lúc' },
      { key: 'viec', label: 'Việc' },
      { key: 'nguoi', label: 'Người làm' },
      { key: 'doiTuong', label: 'Đối tượng' },
      { key: 'soTienViec', label: 'Số tiền (đồng)' },
      { key: 'lyDoViec', label: 'Lý do' },
    ],
    rows: actions.map((a) => ({
      ma: a.ma,
      luc: vnTime(a.luc),
      viec: NAMES[a.ma],
      nguoi: names.get(a.userId) ?? '',
      doiTuong: a.doiTuong,
      soTienViec: a.soTien,
      lyDoViec: a.lyDo,
    })),
  };
}
