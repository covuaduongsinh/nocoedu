import type { DatabaseManager } from '@nocobase/db';

import { unexcusedAbsenceDeducts } from '../so-du.js';
import {
  docTrangThaiHienCo,
  ghiKeHoach,
  moPhongGhi,
  ghiNhatKy,
  userExists,
} from './ghi.js';
import type { CapNhatKetQua } from './cap-nhat.js';
import { inBaoCaoHocPhi } from './nap-hoc-phi.js';
import {
  lapKeHoach,
  nhomLoi,
  PLAN_TABLES,
  tongKetTheoBang,
  type BalanceRow,
  type Plan,
  type PlanTable,
  type TableTotals,
} from './ke-hoach.js';
import { LarkImportError, readLarkData, type LarkSource } from './nguon.js';
import { lapSach, type SachKetQua, type SachPlan } from './sach.js';
import {
  lapThanhToan,
  type ThanhToanKetQua,
  type ThanhToanPlan,
  type ThanhToanProblem,
} from './thanh-toan.js';

/** Tables the command could not read and skips. None now: `Contact` and `Deal HP` are read since DS-60 phase 3. */
export const SKIPPED_TABLES: readonly string[] = [];

/** Codes of mistakes in how the command is used (flags, environment): the command exits with code 2 for them. */
export const USAGE_ERROR_CODES: readonly string[] = [
  'LARK_HAI_CHE_DO',
  'LARK_THIEU_USER',
  'LARK_DELAY_SAI',
  'LARK_THIEU_BIEN',
  'LARK_USER_KHONG_TON_TAI',
  'LARK_UPDATE_DA_DONG',
];

export interface ImportOptions {
  readonly commit: boolean;
  readonly userId: string | null;
  readonly delayMs: number;
  /** `--update`: also edit the rows an earlier run imported. */
  readonly update?: boolean;
}

/** 01/01/2027 00:00 in Vietnam (UTC+7): from then on NocoEdu holds the attendance and `--update` is refused. */
const UPDATE_CLOSED_AT = Date.parse('2027-01-01T00:00:00+07:00');

/**
 * The flags of `edu import-lark`. `--dry-run` is the default; `--dry-run` and `--commit` together are refused, and
 * `--commit` needs `--user` (the person who runs it, written on every row as the creator). Exit code 2 for all of them.
 */
export function parseImportOptions(
  flags: {
    readonly dryRun?: boolean;
    readonly commit?: boolean;
    readonly user?: string;
    readonly delayMs?: number;
    readonly update?: boolean;
  },
  now: Date = new Date(),
): ImportOptions {
  if (flags.dryRun && flags.commit)
    throw new LarkImportError(
      'LARK_HAI_CHE_DO',
      'Use either --dry-run or --commit, not both.',
    );
  if (flags.commit && !flags.user?.trim())
    throw new LarkImportError(
      'LARK_THIEU_USER',
      '--commit needs --user <id>: the user who runs the import.',
    );
  if (flags.update && now.getTime() >= UPDATE_CLOSED_AT)
    throw new LarkImportError(
      'LARK_UPDATE_DA_DONG',
      '--update is closed since 2027-01-01 (Vietnam time): attendance is marked in NocoEdu and Lark must not overwrite it.',
    );
  const delayMs = flags.delayMs ?? 1200;
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000)
    throw new LarkImportError(
      'LARK_DELAY_SAI',
      '--delay-ms must be a whole number between 0 and 60000.',
    );
  return {
    commit: flags.commit === true,
    userId: flags.commit ? (flags.user as string).trim() : null,
    delayMs,
    ...(flags.update ? { update: true } : {}),
  };
}

/**
 * What the simulated write found (`moPhongGhi`): the balance of every student after the import, by Lark record id, or
 * the names of what refused the write. `null`: no simulation (a commit report, or a plan with structural errors).
 */
export type Simulation =
  | {
      readonly ok: true;
      readonly soDu: ReadonlyMap<string, number>;
      readonly thanhToan?: ThanhToanKetQua;
      readonly sach?: SachKetQua;
    }
  | { readonly ok: false; readonly hint: string }
  | null;

/** The books of `Sách` in the report: counts, Lark ids and reason codes. */
export interface SachBaoCao {
  readonly doc: boolean;
  readonly dong: number;
  readonly problems: readonly {
    code: string;
    count: number;
    ids: readonly string[];
  }[];
  readonly warnings: readonly {
    code: string;
    count: number;
    ids: readonly string[];
  }[];
  readonly ghi?: {
    readonly tao: number;
    readonly trung: number;
    readonly daCoKyHieu: number;
    readonly phatTao: number;
    readonly phatTrung: number;
    readonly phatKhongCo: number;
    readonly nopTao: number;
    readonly nopTrung: number;
    readonly nopKhongCo: number;
    readonly hocTao: number;
    readonly hocTrung: number;
    readonly hocKhongCo: number;
  };
  /** The books each student learns or has finished. */
  readonly hoc: { readonly dong: number; readonly boQua: number };
  /** The book money of `Tổng Deal`. */
  readonly nop: {
    readonly dong: number;
    readonly problems: readonly {
      code: string;
      count: number;
      ids: readonly string[];
    }[];
  };
  /** The handouts of `Từng lần phát sách`. */
  readonly phat: {
    readonly doc: boolean;
    readonly dong: number;
    readonly problems: readonly {
      code: string;
      count: number;
      ids: readonly string[];
    }[];
  };
}

function nhomSach(items: readonly { id: string; code: string }[]) {
  const groups = new Map<string, string[]>();
  for (const item of items)
    groups.set(item.code, [...(groups.get(item.code) ?? []), item.id]);
  return [...groups]
    .map(([code, ids]) => ({ code, count: ids.length, ids: ids.slice(0, 20) }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function baoCaoSach(plan: SachPlan, ketQua?: SachKetQua): SachBaoCao {
  return {
    doc: plan.doc,
    dong: plan.rows.length,
    problems: nhomSach(plan.problems),
    warnings: nhomSach(plan.warnings),
    hoc: { dong: plan.hoc.length, boQua: plan.hocBoQua },
    nop: {
      dong: plan.nop.length,
      problems: nhomSach(plan.nopProblems),
    },
    phat: {
      doc: plan.phatDoc,
      dong: plan.phat.length,
      problems: nhomSach(plan.phatProblems),
    },
    ...(ketQua
      ? {
          ghi: {
            tao: ketQua.tao,
            trung: ketQua.trung,
            daCoKyHieu: ketQua.daCoKyHieu.length,
            phatTao: ketQua.phatTao,
            phatTrung: ketQua.phatTrung,
            phatKhongCo: ketQua.phatKhongCo,
            nopTao: ketQua.nopTao,
            nopTrung: ketQua.nopTrung,
            nopKhongCo: ketQua.nopKhongCo,
            hocTao: ketQua.hocTao,
            hocTrung: ketQua.hocTrung,
            hocKhongCo: ketQua.hocKhongCo,
          },
        }
      : {}),
  };
}

/** The tuition payments of `Tổng Deal` in the report: counts, Lark ids, reason codes and sums in dong. */
export interface ThanhToanBaoCao {
  /** False: the app cannot read `Tổng Deal`, so no payment is imported. */
  readonly doc: boolean;
  readonly dong: number;
  readonly tongTien: number;
  readonly khongHocPhi: number;
  readonly problems: readonly NhomThanhToan[];
  readonly warnings: readonly NhomThanhToan[];
  /** What the write did (a commit) or would do (a dry run's simulation); absent when there was none. */
  readonly ghi?: {
    readonly tao: number;
    readonly trung: number;
    readonly khongCoGoi: number;
    readonly tienKhongCoGoi: number;
    readonly khongGan: number;
    readonly tongTien: number;
  };
}
export interface NhomThanhToan {
  readonly code: string;
  readonly count: number;
  readonly tongTien: number;
  readonly ids: readonly string[];
}

function nhomThanhToan(
  items: readonly ThanhToanProblem[],
): readonly NhomThanhToan[] {
  const groups = new Map<
    string,
    { count: number; sum: number; ids: string[] }
  >();
  for (const item of items) {
    const group = groups.get(item.code) ?? { count: 0, sum: 0, ids: [] };
    group.count += 1;
    group.sum += item.soTien;
    if (group.ids.length < 20) group.ids.push(item.id);
    groups.set(item.code, group);
  }
  return [...groups]
    .map(([code, g]) => ({
      code,
      count: g.count,
      tongTien: g.sum,
      ids: g.ids,
    }))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export function baoCaoThanhToan(
  plan: ThanhToanPlan,
  ketQua?: ThanhToanKetQua,
): ThanhToanBaoCao {
  return {
    doc: plan.doc,
    dong: plan.rows.length,
    tongTien: plan.rows.reduce((sum, row) => sum + row.soTien, 0),
    khongHocPhi: plan.khongHocPhi,
    problems: nhomThanhToan(plan.problems),
    warnings: nhomThanhToan(plan.warnings),
    ...(ketQua
      ? {
          ghi: {
            tao: ketQua.tao,
            trung: ketQua.trung,
            khongCoGoi: ketQua.khongCoGoi.length,
            tienKhongCoGoi: ketQua.khongCoGoi.reduce(
              (sum, item) => sum + item.soTien,
              0,
            ),
            khongGan: ketQua.khongGan,
            tongTien: ketQua.tongTien,
          },
        }
      : {}),
  };
}

export interface ImportReport {
  readonly mode: 'dry-run' | 'commit';
  /** The simulated write of a dry run: how many students end with a balance other than the recomputed one, or why it failed. */
  readonly simulation:
    | { readonly ok: true; readonly khacTinhLai: number }
    | { readonly ok: false; readonly hint: string }
    | null;
  readonly tables: Readonly<Record<PlanTable, TableTotals>>;
  readonly problems: ReturnType<typeof nhomLoi>;
  readonly warnings: ReturnType<typeof nhomLoi>;
  readonly structural: readonly string[];
  readonly balance: {
    readonly match: number;
    readonly differ: number;
    readonly unknown: number;
    /** Codes only (`HV-…`), the balance on Lark, the recomputed one and the difference. */
    readonly rows: readonly BalanceRow[];
  };
  readonly skippedTables: readonly string[];
  /** The tuition of `Tổng Deal` (money); absent in a report built without it. */
  readonly thanhToan?: ThanhToanBaoCao;
  /** The books of `Sách`; absent in a report built without it. */
  readonly sach?: SachBaoCao;
  /** The test-day sessions not deducted (`hoc_thu`). */
  readonly mienTruHocThu?: Plan['mienTruHocThu'];
  readonly written?: Readonly<Record<PlanTable, number>>;
  readonly ledgerRows?: number;
  readonly boSung?: number;
  /** `--update` only: rows edited, left alone, gone from Lark, and the balances moved. */
  readonly capNhat?: CapNhatKetQua;
}

export function taoBaoCao(
  plan: Plan,
  mode: 'dry-run' | 'commit',
  simulation: Simulation = null,
  thanhToan?: ThanhToanPlan,
  sach?: SachPlan,
): ImportReport {
  // "Tính lại từ Lark" is what Lark alone gives; "số dư sau nhập" is what the database holds after the write, read after
  // a simulated write that was rolled back (mode dry-run) — the two differ when earlier data was changed since.
  const rows = plan.balances.map((row) => ({
    ...row,
    soDuSauNhap:
      simulation?.ok === true
        ? (simulation.soDu.get(row.hocVienKey) ?? null)
        : null,
  }));
  const differ = rows.filter(
    (row) => row.difference !== null && row.difference !== 0,
  );
  return {
    mode,
    simulation:
      simulation === null
        ? null
        : simulation.ok
          ? {
              ok: true,
              khacTinhLai: rows.filter(
                (row) =>
                  row.soDuSauNhap !== null &&
                  row.soDuSauNhap !== row.recomputed,
              ).length,
            }
          : { ok: false, hint: simulation.hint },
    tables: tongKetTheoBang(plan),
    problems: nhomLoi(plan.problems),
    warnings: nhomLoi(plan.warnings),
    structural: plan.structural,
    balance: {
      match: rows.filter((row) => row.difference === 0).length,
      differ: differ.length,
      unknown: rows.filter((row) => row.difference === null).length,
      rows,
    },
    skippedTables: SKIPPED_TABLES,
    mienTruHocThu: plan.mienTruHocThu,
    ...(sach
      ? {
          sach: baoCaoSach(
            sach,
            simulation?.ok === true ? simulation.sach : undefined,
          ),
        }
      : {}),
    ...(thanhToan
      ? {
          thanhToan: baoCaoThanhToan(
            thanhToan,
            simulation?.ok === true ? simulation.thanhToan : undefined,
          ),
        }
      : {}),
  };
}

/** The report as lines of text. Only counts, Lark ids and codes: no name, phone number, email or date of birth. */
export function inBaoCao(report: ImportReport, maxBalanceRows = 200): string[] {
  const lines: string[] = [
    `Chế độ: ${report.mode === 'commit' ? 'GHI THẬT (--commit)' : 'CHẠY THỬ (--dry-run), không ghi gì'}`,
    '',
    'Tổng kết theo bảng (dòng | tạo | trùng | ghép | bổ sung | lỗi):',
  ];
  for (const table of PLAN_TABLES) {
    const t = report.tables[table];
    lines.push(
      `  ${table.padEnd(9)} ${String(t.rows).padStart(6)} | ${String(t.tao).padStart(6)} | ${String(t.trung).padStart(5)} | ${String(t.ghep).padStart(5)} | ${String(t.boSung).padStart(8)} | ${String(t.loi).padStart(5)}`,
    );
  }
  lines.push('');
  if (report.skippedTables.length > 0)
    lines.push(
      `Bảng bị bỏ qua (app không đọc được): ${report.skippedTables.join(', ')}`,
    );
  if (report.structural.length > 0)
    lines.push(
      `LỖI CẤU TRÚC (không cho --commit): ${report.structural.join(', ')}`,
    );
  const printGroups = (title: string, groups: ImportReport['problems']) => {
    if (groups.length === 0) return;
    lines.push('', title);
    for (const group of groups)
      lines.push(
        `  ${group.table} ${group.code}: ${group.count} dòng, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
      );
  };
  printGroups('Dòng bị bỏ (lỗi) theo bảng và lý do:', report.problems);
  printGroups('Cảnh báo (vẫn nhập):', report.warnings);
  const kept = report.warnings
    .filter(
      (g) =>
        g.code === 'GOI_CU_LARK_SODU' || g.code === 'DIEM_DANH_CU_KHONG_TRU',
    )
    .reduce((sum, g) => sum + g.count, 0);
  if (kept > 0 && !report.capNhat)
    lines.push(
      '',
      `Học viên đã nhập trước giai đoạn 3 và GIỮ số dư cũ (bỏ qua Deal HP của họ, xem docs/lark/nhap-production.md): ${kept}.`,
    );
  const changed = report.warnings
    .filter((g) => g.code === 'DEAL_DA_DOI' || g.code === 'SO_DU_LARK_DA_DOI')
    .reduce((sum, g) => sum + g.count, 0);
  if (changed > 0)
    lines.push(
      '',
      `Deal hoặc số dư trên Lark đã đổi từ lần nhập trước; gói đã ghi KHÔNG được sửa${report.capNhat ? ' (Deal không còn cho buổi nào, hoặc thiếu số dư/ngày)' : ''}, số dư tính theo giá trị đã ghi: ${changed}.`,
    );
  lines.push(
    '',
    `So sánh số dư buổi tính lại với số dư trên Lark: ${report.balance.match} khớp, ${report.balance.differ} lệch, ${report.balance.unknown} không so được.`,
  );
  if (report.simulation?.ok === false)
    lines.push(
      '',
      `MÔ PHỎNG GHI LỖI: --commit sẽ không ghi được${report.simulation.hint ? ` (bị từ chối bởi: ${report.simulation.hint})` : ''}; không có cột "số dư sau nhập".`,
    );
  if (report.simulation?.ok === true)
    lines.push(
      `Số dư sau nhập là số dư thật --commit sẽ ghi (đọc lại từ CSDL sau một lần ghi thử đã hoàn tác). ${report.simulation.khacTinhLai} học viên có số dư sau nhập khác số tính lại từ Lark (dữ liệu đã nhập trước đó, hoặc Lark đã đổi).`,
    );
  const differing = report.balance.rows.filter(
    (row) =>
      row.difference !== 0 ||
      (row.soDuSauNhap !== null &&
        row.soDuSauNhap !== undefined &&
        row.soDuSauNhap !== row.recomputed),
  );
  if (differing.length > 0) {
    lines.push(
      '  mã học viên cũ | trên Lark | Σ tồn Deal | tính lại từ Lark | số dư sau nhập | chênh (tính lại − Lark)',
    );
    for (const row of differing.slice(0, maxBalanceRows))
      lines.push(
        `  ${row.externalCode} | ${row.larkBalance ?? '?'} | ${row.dealRemaining ?? '?'} | ${row.recomputed}${row.giuSoDuCu ? ' (giữ số dư cũ)' : ''} | ${row.soDuSauNhap ?? '?'} | ${row.difference ?? '?'}`,
      );
    if (differing.length > maxBalanceRows)
      lines.push(
        `  … còn ${differing.length - maxBalanceRows} dòng (dùng --json)`,
      );
  }
  const trial = report.mienTruHocThu ?? [];
  lines.push(
    '',
    `Buổi học test không trừ (nhập là "Học thử"): ${trial.length}.`,
  );
  if (trial.length > 0)
    lines.push(`  ${trial.map((row) => row.externalCode).join(', ')}`);
  if (report.capNhat) lines.push(...inCapNhat(report, maxBalanceRows));
  if (report.capNhat?.hocPhi)
    lines.push(
      '',
      'Bước cộng học phí (như `edu nap-hoc-phi`, cùng giao dịch):',
      ...inBaoCaoHocPhi(
        { ...report.capNhat.hocPhi, mode: report.mode },
        maxBalanceRows,
      ),
    );
  if (report.sach) lines.push(...inSach(report.sach));
  if (report.thanhToan) lines.push(...inThanhToan(report.thanhToan));
  if (report.written && report.mode === 'commit')
    lines.push(
      '',
      `Đã ghi: ${PLAN_TABLES.map((t) => `${t} ${report.written?.[t] ?? 0}`).join(', ')}; sổ số dư ${report.ledgerRows ?? 0} dòng; liên kết phụ huynh bổ sung ${report.boSung ?? 0}.`,
    );
  return lines;
}

/** The tables of `--update` that are not tables of the plan. */
const OTHER_TABLES = [
  'hocVienPhuHuynh',
  'thanhToan',
  'sach',
  'phatSach',
  'nopSach',
  'sachHoc',
] as const;

/** `--update`: new, edited, unchanged and skipped per table; the columns edited; balances; rows gone from Lark. */
function inCapNhat(report: ImportReport, max: number): string[] {
  const capNhat = report.capNhat as CapNhatKetQua;
  const created: Record<string, number> = {
    ...report.written,
    thanhToan: report.thanhToan?.ghi?.tao ?? 0,
    sach: report.sach?.ghi?.tao ?? 0,
    phatSach: report.sach?.ghi?.phatTao ?? 0,
    nopSach: report.sach?.ghi?.nopTao ?? 0,
    sachHoc: report.sach?.ghi?.hocTao ?? 0,
    hocVienPhuHuynh: report.boSung ?? 0,
  };
  const existed: Record<string, number> = {
    thanhToan: report.thanhToan?.ghi?.trung ?? 0,
    sach: report.sach?.ghi?.trung ?? 0,
    phatSach: report.sach?.ghi?.phatTrung ?? 0,
    nopSach: report.sach?.ghi?.nopTrung ?? 0,
    sachHoc: report.sach?.ghi?.hocTrung ?? 0,
  };
  for (const table of PLAN_TABLES)
    existed[table] = report.tables[table].trung + report.tables[table].ghep;
  const lines = [
    '',
    'Chế độ cập nhật (--update), bảng: thêm mới | cập nhật | giữ nguyên | bỏ qua',
  ];
  for (const table of [...PLAN_TABLES, ...OTHER_TABLES]) {
    const updated = capNhat.rows.filter((row) => row.table === table).length;
    const skipped =
      capNhat.skipped.filter((row) => row.table === table).length +
      ((report.tables as Record<string, TableTotals>)[table]?.loi ?? 0);
    lines.push(
      `  ${table}: ${created[table] ?? 0} | ${updated} | ${Math.max(0, (existed[table] ?? 0) - updated)} | ${skipped}`,
    );
  }
  if (capNhat.rows.length > 0) {
    lines.push('', 'Dòng được cập nhật (bảng, mã Lark: các trường đổi):');
    for (const row of capNhat.rows.slice(0, max))
      lines.push(`  ${row.table} ${row.id}: ${row.fields.join(', ')}`);
    if (capNhat.rows.length > max)
      lines.push(`  … còn ${capNhat.rows.length - max} dòng (dùng --json)`);
  }
  if (capNhat.skipped.length > 0) {
    lines.push('', 'Thay đổi KHÔNG áp dụng:');
    for (const row of capNhat.skipped.slice(0, max))
      lines.push(`  ${row.table} ${row.id}: ${row.code}`);
    if (capNhat.skipped.length > max)
      lines.push(`  … còn ${capNhat.skipped.length - max} dòng (dùng --json)`);
  }
  if (capNhat.phatSachChuaCoGia.length > 0) {
    const ids = capNhat.phatSachChuaCoGia;
    lines.push(
      '',
      `Lượt phát sách đang ghi 0 đồng vì sách chưa có giá (KHÔNG tự điền bù): ${ids.length}`,
      `  ${ids.slice(0, max).join(', ')}${ids.length > max ? ' …' : ''}`,
    );
  }
  if (capNhat.balances.length > 0) {
    lines.push('', 'Số dư buổi thay đổi trong lượt này (mã | trước → sau):');
    for (const row of capNhat.balances.slice(0, max))
      lines.push(`  ${row.externalCode} | ${row.truoc} → ${row.sau}`);
    if (capNhat.balances.length > max)
      lines.push(`  … còn ${capNhat.balances.length - max} dòng (dùng --json)`);
  }
  if (capNhat.missing.length > 0) {
    lines.push(
      '',
      'Không còn trên Lark (giữ nguyên trong NocoEdu, KHÔNG xóa):',
    );
    for (const group of capNhat.missing)
      lines.push(
        `  ${group.table}: ${group.ids.length} dòng: ${group.ids.slice(0, 20).join(', ')}${group.ids.length > 20 ? ' …' : ''}`,
      );
  }
  return lines;
}

/** The books part of the report as lines: counts, Lark ids and codes, never a title. */
function inSach(report: SachBaoCao): string[] {
  if (!report.doc)
    return ['', 'Sách: app KHÔNG đọc được bảng Sách, không nhập cuốn nào.'];
  const lines = ['', `Sách: ${report.dong} cuốn hợp lệ.`];
  for (const group of report.problems)
    lines.push(
      `  BỎ ${group.code}: ${group.count} dòng, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
    );
  for (const group of report.warnings)
    lines.push(
      `  Cảnh báo ${group.code}: ${group.count} dòng, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
    );
  if (report.ghi)
    lines.push(
      `  Ghi (hoặc ghi thử): tạo ${report.ghi.tao}, đã có sẵn ${report.ghi.trung}, ký hiệu đã có sẵn trong NocoEdu ${report.ghi.daCoKyHieu}.`,
    );
  if (!report.phat.doc)
    lines.push('Phát sách: app KHÔNG đọc được bảng Từng lần phát sách.');
  else {
    lines.push(
      `Tiền sách đã nộp (Tổng Deal): ${report.nop.dong} khoản hợp lệ.`,
    );
    for (const group of report.nop.problems)
      lines.push(
        `  BỎ ${group.code}: ${group.count} dòng, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
      );
    if (report.ghi)
      lines.push(
        `  Ghi (hoặc ghi thử): tạo ${report.ghi.nopTao}, đã có sẵn ${report.ghi.nopTrung}, không tìm thấy học viên ${report.ghi.nopKhongCo}.`,
      );
    lines.push(
      `Sách của học viên (đang học, đã học): ${report.hoc.dong} cặp học viên - sách hợp lệ, bỏ qua ${report.hoc.boQua} liên kết tới sách không nhập.`,
    );
    if (report.ghi)
      lines.push(
        `  Ghi (hoặc ghi thử): tạo ${report.ghi.hocTao}, đã có sẵn ${report.ghi.hocTrung}, không tìm thấy học viên hoặc sách ${report.ghi.hocKhongCo}.`,
      );
    lines.push(`Phát sách: ${report.phat.dong} lượt hợp lệ.`);
    for (const group of report.phat.problems)
      lines.push(
        `  BỎ ${group.code}: ${group.count} dòng, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
      );
    if (report.ghi)
      lines.push(
        `  Ghi (hoặc ghi thử): tạo ${report.ghi.phatTao}, đã có sẵn ${report.ghi.phatTrung}, không tìm thấy học viên hoặc sách ${report.ghi.phatKhongCo}.`,
      );
  }
  return lines;
}

const dong = (value: number): string => `${value.toLocaleString('vi-VN')} đ`;

/** The money part of the report as lines: counts, codes and sums, never a name. */
function inThanhToan(report: ThanhToanBaoCao): string[] {
  if (!report.doc)
    return [
      '',
      'Tiền học phí (Tổng Deal): app KHÔNG đọc được bảng này, không nhập khoản nào.',
    ];
  const lines = [
    '',
    `Tiền học phí (Tổng Deal): ${report.dong} khoản hợp lệ, tổng ${dong(report.tongTien)} (${report.khongHocPhi} dòng không có học phí, bỏ qua).`,
  ];
  for (const group of report.problems)
    lines.push(
      `  BỎ ${group.code}: ${group.count} khoản, ${dong(group.tongTien)}, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
    );
  for (const group of report.warnings)
    lines.push(
      `  Cảnh báo ${group.code}: ${group.count} khoản, ${dong(group.tongTien)}, ví dụ ${group.ids.slice(0, 5).join(', ')}`,
    );
  if (report.ghi)
    lines.push(
      `  Ghi (hoặc ghi thử): tạo ${report.ghi.tao} (${dong(report.ghi.tongTien)}), đã có sẵn ${report.ghi.trung}, trong đó ${report.ghi.khongGan} khoản ghi không gắn gói (học viên chưa có gói nào), bỏ vì không có học viên ${report.ghi.khongCoGoi} (${dong(report.ghi.tienKhongCoGoi)}).`,
    );
  return lines;
}

/**
 * Runs the import. Reads Lark into memory, builds the plan, and either returns the report (`--dry-run`: nothing is
 * written, not even the log) or writes the same plan in one transaction and logs the run (`--commit`).
 */
export async function chayNhap(
  database: DatabaseManager,
  source: LarkSource,
  options: ImportOptions,
  log: (line: string) => void = () => {},
): Promise<ImportReport> {
  if (options.commit && !(await userExists(database, options.userId ?? ''))) {
    throw new LarkImportError(
      'LARK_USER_KHONG_TON_TAI',
      '--user does not match any user of this application.',
    );
  }
  const data = await readLarkData(source, log);
  const existing = await docTrangThaiHienCo(database);
  const plan = lapKeHoach(data, existing, {
    unexcusedAbsenceDeducts: unexcusedAbsenceDeducts(process.env),
    update: options.update,
  });
  const capNhat = options.update ? data : undefined;
  // The students the plan holds, new or already in NocoEdu: a payment or a book of anybody else cannot be placed.
  const students = new Set(plan.hocVien.map((row) => row.externalId));
  const sach = lapSach(data, students);
  const thanhToan = lapThanhToan(data, students);
  if (!options.commit) {
    // The dry run runs the write of `--commit` inside a transaction and rolls it back, so "số dư sau nhập" is the
    // balance the commit leaves. Nothing stays, not even the log row. A plan with structural errors is not written.
    let simulation: Simulation = null;
    let simulated: Awaited<ReturnType<typeof ghiKeHoach>> | undefined;
    if (plan.structural.length === 0) {
      try {
        const result = await moPhongGhi(database, plan, {
          userId: 'dry-run',
          thanhToan,
          sach,
          capNhat,
        });
        simulated = result.totals;
        simulation = {
          ok: true,
          soDu: result.soDu,
          thanhToan: result.totals.thanhToan,
          sach: result.totals.sach,
        };
      } catch (error) {
        simulation = { ok: false, hint: identifiersOf(error) };
      }
    }
    const report = taoBaoCao(plan, 'dry-run', simulation, thanhToan, sach);
    return {
      ...report,
      ...(simulated?.capNhat
        ? {
            // What the commit would add and edit.
            written: simulated.written,
            boSung: simulated.boSung,
            capNhat: simulated.capNhat,
          }
        : {}),
    };
  }
  const report = taoBaoCao(plan, 'commit', null, thanhToan, sach);
  if (plan.structural.length > 0)
    throw new LarkImportError(
      'LARK_KE_HOACH_LOI_CAU_TRUC',
      `The plan has structural errors (${plan.structural.join(', ')}); nothing was written.`,
    );

  const startedAt = new Date();
  const userId = options.userId as string;
  let result: Awaited<ReturnType<typeof ghiKeHoach>>;
  try {
    result = await ghiKeHoach(database, plan, {
      userId,
      thanhToan,
      sach,
      capNhat,
    });
  } catch (error) {
    // The transaction rolled back. The failure is kept in its own row as codes and identifiers only (no message that
    // could hold a value), and the command names the table or constraint that refused the write.
    const hint = identifiersOf(error);
    try {
      await ghiNhatKy(database, {
        batDauLuc: startedAt,
        nguoiChayId: userId,
        trangThai: 'that_bai',
        tongKet: {
          ...report,
          // the balance table is left out of a failure row: it is large and says nothing about the failure
          balance: { ...report.balance, rows: [] },
          error: error instanceof LarkImportError ? error.code : 'GHI_THAT_BAI',
          ...(hint ? { hint } : {}),
        },
      });
    } catch {
      // The write failed first; a log row that cannot be written changes nothing for the person reading the error.
    }
    throw error instanceof LarkImportError
      ? error
      : new LarkImportError(
          'LARK_GHI_THAT_BAI',
          `The write failed and was rolled back${hint ? ` (refused by: ${hint})` : ''}; see the log row of this run.`,
        );
  }

  // The data is committed from here on. A failure to write the log row must not be reported as a rollback, and it
  // must not add a "failed" row: running the command again shows every row as a duplicate.
  const done = {
    ...report,
    thanhToan: baoCaoThanhToan(thanhToan, result.thanhToan),
    sach: baoCaoSach(sach, result.sach),
    written: result.written,
    ledgerRows: result.ledgerRows,
    boSung: result.boSung,
    ...(result.capNhat ? { capNhat: result.capNhat } : {}),
  };
  try {
    await ghiNhatKy(database, {
      batDauLuc: startedAt,
      nguoiChayId: userId,
      trangThai: 'thanh_cong',
      tongKet: done,
    });
  } catch {
    throw new LarkImportError(
      'LARK_DA_GHI_LOI_NHAT_KY',
      'The data was written and committed, but the log row could not be written. Nothing was rolled back; run --dry-run to see every row as a duplicate.',
    );
  }
  return done;
}

/**
 * Names of the tables, columns or constraints in a database error, never the values: `UNIQUE constraint failed:
 * eduCoSo.ma` (SQLite) or `constraint "uq_edu_co_so_ma"` (PostgreSQL). Anything else gives an empty string.
 */
export function identifiersOf(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  const names: string[] = [];
  const sqlite =
    /(?:UNIQUE|NOT NULL|FOREIGN KEY|CHECK) constraint failed: ([\w.]+(?:, [\w.]+)*)/u.exec(
      message,
    );
  if (sqlite?.[1]) names.push(sqlite[1]);
  for (const match of message.matchAll(
    /(?:constraint|relation|table|column) "(\w+)"/gu,
  ))
    if (match[1]) names.push(match[1]);
  return [...new Set(names)].join('; ');
}
