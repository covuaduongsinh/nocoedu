import {
  AuthorizationDeniedError,
  type AuthorizationContext,
} from '@nocobase/authorization/core';
import type { DatabaseManager, RepositoryPolicy } from '@nocobase/db';
import { z } from 'zod';

import { needsCollection } from './can-thu.js';
import {
  recognisedByMonthAndBranch,
  recognisedRevenueReport,
  unearnedTuitionReport,
} from './doanh-thu-ghi-nhan-bao-cao.js';
import { studentsWithConsent } from './dong-y.js';
import { careKpiReport } from './kpi-cham-soc-bao-cao.js';
import { funnelReport } from './pheu-tuyen-sinh.js';
import {
  backlogReport,
  conversionTimeReport,
  workloadReport,
} from './tuyen-sinh-sau-bao-cao.js';
import { kpiReport } from './kpi-bao-cao.js';
import { churnReport, winBackReport } from './roi-bo-bao-cao.js';
import { renewalReport } from './tai-tuc-bao-cao.js';
import { activeSkills, readCatalog, readGaps } from './kien-thuc-doc.js';
import { asText } from './names.js';
import { noClassReport, studentGroupReport } from './nhom-hoc-vien.js';
import { branchComparisonReport } from './so-co-so.js';
import { sensitiveReport } from './viec-nhay-cam.js';
import { isActivePayment } from './thanh-toan.js';
import { addDays, PRESENT_STATUSES, todayVn } from './so-du.js';
import { eduError } from '../routes/edu-support.js';

export const REPORTS = [
  'siSo',
  'chuyenCan',
  'sapHetBuoi',
  'soDuAm',
  'thieuDongY',
  'nghiDai',
  'doanhThu',
  'loHongKienThuc',
  'kpiGiuChan',
  'doanhThuGhiNhan',
  'hocPhiChuaDay',

  'taiTuc',
  'kpiChamSoc',
  'pheuTuyenSinh',
  'tuyenSinhThoiGianChot',
  'tuyenSinhTonDong',
  'tuyenSinhTaiViec',
  'roiBo',
  'quayLai',
  'nhomHocVien',
  'chuaCoLop',
  'soSanhCoSo',
  'viecNhayCam',
] as const;

export type ReportKind = (typeof REPORTS)[number];

const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/u);

export const ReportInput = z.object({
  loai: z.enum(REPORTS),
  tuNgay: z.iso.date().optional(),
  denNgay: z.iso.date().optional(),
  tuThang: Month.optional(),
  denThang: Month.optional(),
  // The grouping of `doanhThuGhiNhan`.
  nhom: z.enum(['coSo', 'lop', 'hlv']).optional(),
  coSoId: z.coerce.number().int().positive().optional(),
  lopId: z.coerce.number().int().positive().optional(),
});

export type ReportInputType = z.infer<typeof ReportInput>;

export type ReportCell = string | number | null;
export interface EduReport {
  readonly columns: readonly { key: string; label: string }[];
  readonly rows: readonly Record<string, ReportCell>[];
}

type Row = Record<string, unknown>;

/** The composite action that gates each report. */
export const REPORT_GATE: Record<ReportKind, string> = {
  siSo: 'edu.hocVien',
  chuyenCan: 'edu.diemDanh',
  sapHetBuoi: 'edu.hocVien',
  soDuAm: 'edu.hocVien',
  thieuDongY: 'edu.hocVien',
  nghiDai: 'edu.diemDanh',
  doanhThu: 'edu.thanhToan',
  loHongKienThuc: 'edu.kienThuc',
  // A management figure: the people who see the revenue (administrator, accountant, branch manager), never a coach.
  kpiGiuChan: 'edu.thanhToan',
  // Revenue by the session taught and tuition collected for sessions not taught (D1-04b): the people who see the
  // revenue; the packages, ledger, attendance and sessions are checked inside.
  doanhThuGhiNhan: 'edu.thanhToan',
  hocPhiChuaDay: 'edu.thanhToan',

  // The renewal rate reads the packages and the balance ledger (`edu.soDu` is checked inside): never a coach.
  taiTuc: 'edu.goiHoc',
  // The care KPIs (D2-13): who reads the care log.
  kpiChamSoc: 'edu.chamSoc',
  // The admissions funnel (D2-02b): who reads the contacts.
  pheuTuyenSinh: 'edu.tuyenSinh',
  // The deeper admissions reports (G4): the same gate, derived from the same contacts.
  tuyenSinhThoiGianChot: 'edu.tuyenSinh',
  tuyenSinhTonDong: 'edu.tuyenSinh',
  tuyenSinhTaiViec: 'edu.tuyenSinh',
  // Leaving and coming back (D2-06): who reads the status history, never a coach.
  roiBo: 'edu.trangThaiHv',
  quayLai: 'edu.trangThaiHv',
  // The one definition of "studying" (V-20): the groups need the register, the list of students without a class not.
  nhomHocVien: 'edu.diemDanh',
  chuaCoLop: 'edu.hocVien',
  // The branches side by side (V-20): management figures, each read again through the gate of its own report.
  soSanhCoSo: 'edu.thanhToan',
  // Sensitive actions (V-20): the administrator only, who alone may also close a pay period (checked inside).
  viecNhayCam: 'edu.luong',
};

const PAGE = 100;
export const MAX_REPORT_ROWS = 5000;
const PRESENT: readonly string[] = PRESENT_STATUSES;

const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    out.push(items.slice(i, i + size));
  return out;
};

const num = (value: unknown): number => Number(value);

const denied = () =>
  eduError(
    'PERMISSION_DENIED',
    'EDU_PERMISSION_DENIED',
    'This report is not allowed.',
  );

export async function policiesForAuthz(
  authz: AuthorizationContext,
  resource: string,
  action: string,
): Promise<Readonly<Record<string, RepositoryPolicy>>> {
  const decision = await authz.authorize({
    resource: { type: 'composite', id: resource },
    action,
  });
  const policies = decision.conditions?.database;
  if (decision.effect === 'deny' || !policies) {
    throw new AuthorizationDeniedError(decision);
  }
  return policies;
}

export async function readAllWithPolicy(
  database: DatabaseManager,
  collection: string,
  policy: RepositoryPolicy,
  filter?: unknown,
): Promise<Row[]> {
  const repository = database
    .repository(collection)
    .withPolicy(policy as never) as unknown as {
    findMany(input: unknown): Promise<Row[]>;
  };
  const rows: Row[] = [];
  for (let offset = 0; offset <= MAX_REPORT_ROWS; offset += PAGE) {
    const page = await repository.findMany({
      ...(filter ? { filter } : {}),
      sort: (s: { field: (n: string) => { asc: () => unknown } }) =>
        s.field('id').asc(),
      limit: PAGE,
      offset,
    });
    rows.push(...page);
    if (page.length < PAGE) break;
  }
  if (rows.length > MAX_REPORT_ROWS) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_REPORT_TOO_LARGE',
      'The report covers too many records. Narrow it to one branch or class.',
    );
  }
  return rows;
}

function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  while ((y < ty || (y === ty && m <= tm)) && out.length < 36) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export async function generateEduReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
): Promise<EduReport> {
  const q = () => database.connection().query;

  async function nameMap(
    table: 'eduLop' | 'eduCoSo',
    ids: readonly number[],
  ): Promise<Map<number, string>> {
    const map = new Map<number, string>();
    for (const part of chunks([...new Set(ids)], 200)) {
      const rows = await q()
        .selectFrom(table)
        .select(['id', 'ten'])
        .where('id', 'in', part)
        .execute();
      for (const row of rows) map.set(num(row.id), asText(row.ten));
    }
    return map;
  }

  const gate = await policiesForAuthz(authz, REPORT_GATE[input.loai], 'view');
  const today = todayVn();

  if (input.loai === 'viecNhayCam') {
    await policiesForAuthz(authz, 'edu.luong', 'finalize');
    return sensitiveReport(database);
  }

  if (input.loai === 'soSanhCoSo') {
    if (!gate.eduThanhToan) throw denied();
    return branchComparisonReport(database, authz, input);
  }

  if (input.loai === 'kpiGiuChan') {
    if (!gate.eduThanhToan) throw denied();
    return kpiReport(database, authz, input);
  }

  if (input.loai === 'doanhThuGhiNhan' || input.loai === 'hocPhiChuaDay') {
    if (!gate.eduThanhToan) throw denied();
    return input.loai === 'doanhThuGhiNhan'
      ? recognisedRevenueReport(database, authz, input)
      : unearnedTuitionReport(database, authz, input);
  }

  if (input.loai === 'taiTuc') {
    if (!gate.eduGoiHoc) throw denied();
    return renewalReport(database, authz, input);
  }

  if (input.loai === 'kpiChamSoc') {
    if (!gate.eduTuongTac) throw denied();
    return careKpiReport(database, authz, input, gate.eduTuongTac);
  }

  if (input.loai === 'pheuTuyenSinh') {
    if (!gate.eduLienHe) throw denied();
    return funnelReport(database, input, gate.eduLienHe);
  }

  if (input.loai === 'tuyenSinhThoiGianChot') {
    if (!gate.eduLienHe) throw denied();
    return conversionTimeReport(database, input, gate.eduLienHe);
  }

  if (input.loai === 'tuyenSinhTonDong') {
    if (!gate.eduLienHe) throw denied();
    return backlogReport(database, input, gate.eduLienHe);
  }

  if (input.loai === 'tuyenSinhTaiViec') {
    if (!gate.eduLienHe) throw denied();
    return workloadReport(database, input, gate.eduLienHe);
  }

  if (input.loai === 'roiBo' || input.loai === 'quayLai') {
    const policy = gate.eduHocVienTrangThai;
    if (!policy) throw denied();
    return input.loai === 'roiBo'
      ? churnReport(database, input, policy)
      : winBackReport(database, authz, input, policy);
  }

  if (input.loai === 'doanhThu') {
    const policy = gate.eduThanhToan;
    if (!policy) throw denied();
    const from = input.tuThang ?? addDays(today, -150).slice(0, 7);
    const to = input.denThang ?? today.slice(0, 7);
    const totals = new Map<string, number>();
    const counts = new Map<string, number>();
    for (const month of monthsBetween(from, to)) {
      const payments = await readAllWithPolicy(
        database,
        'eduThanhToan',
        policy,
        (f: { string: (n: string) => { eq: (v: string) => unknown } }) =>
          f.string('thang').eq(month),
      );
      for (const p of payments) {
        if (!isActivePayment(p)) continue;
        if (input.coSoId && num(p.coSoId) !== input.coSoId) continue;
        const key = `${month}|${num(p.coSoId)}`;
        totals.set(key, (totals.get(key) ?? 0) + num(p.soTien));
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    const branches = await nameMap(
      'eduCoSo',
      [...totals.keys()].map((k) => num(k.split('|')[1])),
    );
    // The same month and branch by the sessions taught (D1-04b); `null` for a caller who may not read what it needs.
    const recognised = await recognisedByMonthAndBranch(
      database,
      authz,
      from,
      to,
    );
    const rows = [...totals.entries()]
      .map(([key, total]) => {
        const [thang, coSoId] = key.split('|') as [string, string];
        return {
          thang,
          coSo: branches.get(num(coSoId)) ?? '',
          doanhThu: total,
          soKhoan: counts.get(key) ?? 0,
          trungBinh: Math.round(total / (counts.get(key) || 1)),
          ghiNhan: recognised ? (recognised.get(key) ?? 0) : null,
        };
      })
      .sort((a, b) =>
        `${a.thang}|${a.coSo}`.localeCompare(`${b.thang}|${b.coSo}`, 'vi'),
      );
    return {
      columns: [
        { key: 'thang', label: 'Tháng' },
        { key: 'coSo', label: 'Cơ sở' },
        { key: 'doanhThu', label: 'Doanh thu (đồng)' },
        { key: 'soKhoan', label: 'Số khoản nộp' },
        { key: 'trungBinh', label: 'Trung bình mỗi khoản (đồng)' },
        { key: 'ghiNhan', label: 'Ghi nhận theo buổi dạy (đồng)' },
      ],
      rows,
    };
  }

  const studentPolicy = (await policiesForAuthz(authz, 'edu.hocVien', 'view'))
    .eduHocVien;
  if (!studentPolicy) throw denied();
  let students = await readAllWithPolicy(database, 'eduHocVien', studentPolicy);
  if (input.coSoId) {
    students = students.filter((s) => num(s.coSoId) === input.coSoId);
  }
  if (input.lopId) {
    students = students.filter(
      (s) => s.lopId != null && num(s.lopId) === input.lopId,
    );
  }
  const studentIds = students.map((s) => num(s.id));
  const lops = await nameMap(
    'eduLop',
    students.filter((s) => s.lopId != null).map((s) => num(s.lopId)),
  );
  const branches = await nameMap(
    'eduCoSo',
    students.map((s) => num(s.coSoId)),
  );

  switch (input.loai) {
    case 'nhomHocVien':
      return studentGroupReport(database, students, branches, today);
    case 'chuaCoLop':
      return noClassReport(database, students, branches, today);
    case 'siSo': {
      const count = new Map<string, number>();
      for (const s of students) {
        if (s.trangThai !== 'dang_hoc') continue;
        const key = `${num(s.coSoId)}|${s.lopId == null ? 0 : num(s.lopId)}`;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      const rows = [...count.entries()]
        .map(([key, total]) => {
          const [coSoId, lopId] = key.split('|').map(Number) as [
            number,
            number,
          ];
          return {
            coSo: branches.get(coSoId) ?? '',
            lop: lopId ? (lops.get(lopId) ?? '') : '',
            soHocVien: total,
          };
        })
        .sort((a, b) =>
          `${a.coSo}|${a.lop}`.localeCompare(`${b.coSo}|${b.lop}`, 'vi'),
        );
      return {
        columns: [
          { key: 'coSo', label: 'Cơ sở' },
          { key: 'lop', label: 'Lớp' },
          { key: 'soHocVien', label: 'Sĩ số' },
        ],
        rows,
      };
    }
    case 'sapHetBuoi': {
      const rows = students
        .filter((s) => needsCollection(s))
        .sort((a, b) => num(a.soBuoiConLai) - num(b.soBuoiConLai))
        .map((s) => ({
          ma: asText(s.ma),
          hoTen: asText(s.hoTen),
          lop: s.lopId == null ? '' : (lops.get(num(s.lopId)) ?? ''),
          soBuoiConLai: num(s.soBuoiConLai),
        }));
      return {
        columns: [
          { key: 'ma', label: 'Mã' },
          { key: 'hoTen', label: 'Họ tên' },
          { key: 'lop', label: 'Lớp' },
          { key: 'soBuoiConLai', label: 'Số buổi còn lại' },
        ],
        rows,
      };
    }
    case 'soDuAm': {
      const rows = students
        .filter((s) => s.trangThai === 'dang_hoc' && num(s.soBuoiConLai) < 0)
        .sort((a, b) => num(a.soBuoiConLai) - num(b.soBuoiConLai))
        .map((s) => ({
          ma: asText(s.ma),
          hoTen: asText(s.hoTen),
          coSo: branches.get(num(s.coSoId)) ?? '',
          lop: s.lopId == null ? '' : (lops.get(num(s.lopId)) ?? ''),
          soBuoiConLai: num(s.soBuoiConLai),
          buoiNo: -num(s.soBuoiConLai),
        }));
      return {
        columns: [
          { key: 'ma', label: 'Mã' },
          { key: 'hoTen', label: 'Họ tên' },
          { key: 'coSo', label: 'Cơ sở' },
          { key: 'lop', label: 'Lớp' },
          { key: 'soBuoiConLai', label: 'Số buổi còn lại' },
          { key: 'buoiNo', label: 'Số buổi nợ' },
        ],
        rows,
      };
    }
    case 'loHongKienThuc': {
      const diemDanh = (await policiesForAuthz(authz, 'edu.diemDanh', 'view'))
        .eduDiemDanh;
      const buoiHoc = (await policiesForAuthz(authz, 'edu.buoiHoc', 'view'))
        .eduBuoiHoc;
      const topics = (await policiesForAuthz(authz, 'edu.chuongTrinh', 'view'))
        .eduChuDe;
      const skills = (await policiesForAuthz(authz, 'edu.chuongTrinh', 'view'))
        .eduKyNang;
      const data = gate.eduHocVienKyNang;
      const taught = gate.eduBuoiHocKyNang;
      if (!diemDanh || !buoiHoc || !topics || !skills || !data || !taught)
        throw denied();
      const catalog = await readCatalog(database, {
        chuDe: topics,
        kyNang: skills,
      });
      const usable = activeSkills(catalog);
      const skillOf = new Map(usable.map((skill) => [num(skill.id), skill]));
      const topicOf = new Map(catalog.topics.map((t) => [num(t.id), t]));
      const studying = students.filter((s) => s.trangThai === 'dang_hoc');
      const gaps = await readGaps(
        q(),
        studying.map((s) => ({
          id: num(s.id),
          lopId: s.lopId == null ? null : num(s.lopId),
          nhomId: s.nhomId == null ? null : num(s.nhomId),
        })),
        new Set(skillOf.keys()),
      );
      if (gaps.length > MAX_REPORT_ROWS) {
        throw eduError(
          'FAILED_PRECONDITION',
          'EDU_REPORT_TOO_LARGE',
          'The report covers too many records. Narrow it to one branch or class.',
        );
      }
      const byId = new Map(studying.map((s) => [num(s.id), s]));
      const rows = gaps
        .map((gap) => {
          const student = byId.get(gap.hocVienId);
          const skill = skillOf.get(gap.kyNangId);
          const topic = skill ? topicOf.get(num(skill.chuDeId)) : undefined;
          return {
            ma: asText(student?.ma),
            hoTen: asText(student?.hoTen),
            lop:
              student?.lopId == null
                ? ''
                : (lops.get(num(student.lopId)) ?? ''),
            cap: asText(topic?.levelKey),
            chuDe: asText(topic?.ten),
            kyNang: asText(skill?.ten),
            lyDo: gap.lyDo === 'chua_vung' ? 'Chưa vững' : 'Vắng buổi dạy',
            ngayVang: gap.ngay ?? '',
          };
        })
        .sort(
          (a, b) =>
            a.lop.localeCompare(b.lop, 'vi') ||
            a.hoTen.localeCompare(b.hoTen, 'vi') ||
            a.chuDe.localeCompare(b.chuDe, 'vi') ||
            a.kyNang.localeCompare(b.kyNang, 'vi'),
        );
      return {
        columns: [
          { key: 'ma', label: 'Mã' },
          { key: 'hoTen', label: 'Họ tên' },
          { key: 'lop', label: 'Lớp' },
          { key: 'cap', label: 'Cấp' },
          { key: 'chuDe', label: 'Chủ đề' },
          { key: 'kyNang', label: 'Kỹ năng cần bù' },
          { key: 'lyDo', label: 'Lý do' },
          { key: 'ngayVang', label: 'Ngày vắng buổi dạy' },
        ],
        rows,
      };
    }
    case 'thieuDongY': {
      const studying = students.filter((s) => s.trangThai === 'dang_hoc');
      const covered = await studentsWithConsent(
        q(),
        'hoc_tap',
        studying.map((s) => num(s.id)),
      );
      const rows = studying
        .filter((s) => !covered.has(num(s.id)))
        .sort(
          (a, b) =>
            (branches.get(num(a.coSoId)) ?? '').localeCompare(
              branches.get(num(b.coSoId)) ?? '',
              'vi',
            ) || asText(a.ma).localeCompare(asText(b.ma)),
        )
        .map((s) => ({
          ma: asText(s.ma),
          hoTen: asText(s.hoTen),
          coSo: branches.get(num(s.coSoId)) ?? '',
          lop: s.lopId == null ? '' : (lops.get(num(s.lopId)) ?? ''),
        }));
      return {
        columns: [
          { key: 'ma', label: 'Mã' },
          { key: 'hoTen', label: 'Họ tên' },
          { key: 'coSo', label: 'Cơ sở' },
          { key: 'lop', label: 'Lớp' },
        ],
        rows,
      };
    }
    case 'chuyenCan': {
      const from = input.tuNgay ?? addDays(today, -30);
      const to = input.denNgay ?? today;
      const classPolicy = (await policiesForAuthz(authz, 'edu.lop', 'view'))
        .eduLop;
      const classRows = classPolicy
        ? await readAllWithPolicy(database, 'eduLop', classPolicy)
        : [];
      let visibleClassRows = classRows;
      if (input.coSoId) {
        visibleClassRows = visibleClassRows.filter(
          (r) => num(r.coSoId) === input.coSoId,
        );
      }
      if (input.lopId) {
        visibleClassRows = visibleClassRows.filter(
          (r) => num(r.id) === input.lopId,
        );
      }
      const visibleClasses = new Set(visibleClassRows.map((r) => num(r.id)));
      const tally = new Map<
        number,
        {
          tong: number;
          coMat: number;
          vangCoPhep: number;
          vangKhongPhep: number;
          vangKhongBu: number;
        }
      >();
      for (const part of chunks(studentIds, 400)) {
        const marks = await q()
          .selectFrom('eduDiemDanh')
          .select(['buoiHocId', 'trangThai'])
          .where('hocVienId', 'in', part)
          .execute();
        const sessionIds = [...new Set(marks.map((m) => num(m.buoiHocId)))];
        const sessions = new Map<number, number>();
        for (const ids of chunks(sessionIds, 400)) {
          const rows = await q()
            .selectFrom('eduBuoiHoc')
            .select(['id', 'lopId'])
            .where('id', 'in', ids)
            .where('ngay', '>=', from)
            .where('ngay', '<=', to)
            .execute();
          for (const r of rows) {
            if (visibleClasses.has(num(r.lopId)))
              sessions.set(num(r.id), num(r.lopId));
          }
        }
        for (const m of marks) {
          const lopId = sessions.get(num(m.buoiHocId));
          if (lopId === undefined) continue;
          const t = tally.get(lopId) ?? {
            tong: 0,
            coMat: 0,
            vangCoPhep: 0,
            vangKhongPhep: 0,
            vangKhongBu: 0,
          };
          t.tong += 1;
          const status = asText(m.trangThai);
          if (PRESENT.includes(status)) t.coMat += 1;
          else if (status === 'vang_co_phep') t.vangCoPhep += 1;
          else if (status === 'vang_phep_khong_bu') t.vangKhongBu += 1;
          else t.vangKhongPhep += 1;
          tally.set(lopId, t);
        }
      }
      const classNames = await nameMap('eduLop', [...tally.keys()]);
      const rows = [...tally.entries()]
        .map(([lopId, t]) => ({
          lop: classNames.get(lopId) ?? '',
          tong: t.tong,
          coMat: t.coMat,
          vangCoPhep: t.vangCoPhep,
          vangKhongPhep: t.vangKhongPhep,
          vangKhongBu: t.vangKhongBu,
          tyLe: t.tong ? Math.round((t.coMat / t.tong) * 100) : 0,
        }))
        .sort((a, b) => a.lop.localeCompare(b.lop, 'vi'));
      return {
        columns: [
          { key: 'lop', label: 'Lớp' },
          { key: 'tong', label: 'Lượt điểm danh' },
          { key: 'coMat', label: 'Có mặt hoặc học bù' },
          { key: 'vangCoPhep', label: 'Vắng có phép' },
          { key: 'vangKhongPhep', label: 'Vắng không phép' },
          { key: 'vangKhongBu', label: 'Vắng có phép, không bù' },
          { key: 'tyLe', label: 'Chuyên cần (%)' },
        ],
        rows,
      };
    }
    case 'nghiDai': {
      const cutoff = addDays(today, -14);
      const active = students.filter(
        (s) => s.trangThai === 'dang_hoc' || s.trangThai === 'tam_nghi',
      );
      const last = new Map<number, string>();
      for (const part of chunks(
        active.map((s) => num(s.id)),
        400,
      )) {
        const marks = await q()
          .selectFrom('eduDiemDanh')
          .select(['buoiHocId', 'hocVienId'])
          .where('hocVienId', 'in', part)
          .where('trangThai', 'in', PRESENT)
          .execute();
        const dates = new Map<number, string>();
        for (const ids of chunks(
          [...new Set(marks.map((m) => num(m.buoiHocId)))],
          400,
        )) {
          const rows = await q()
            .selectFrom('eduBuoiHoc')
            .select(['id', 'ngay'])
            .where('id', 'in', ids)
            .execute();
          for (const r of rows) dates.set(num(r.id), asText(r.ngay));
        }
        for (const m of marks) {
          const date = dates.get(num(m.buoiHocId));
          if (date && date > (last.get(num(m.hocVienId)) ?? ''))
            last.set(num(m.hocVienId), date);
        }
      }
      const rows = active
        .filter((s) => (last.get(num(s.id)) ?? '') < cutoff)
        .map((s) => ({
          ma: asText(s.ma),
          hoTen: asText(s.hoTen),
          lop: s.lopId == null ? '' : (lops.get(num(s.lopId)) ?? ''),
          lanCuoiDiHoc: last.get(num(s.id)) ?? '',
        }))
        .sort((a, b) => a.lanCuoiDiHoc.localeCompare(b.lanCuoiDiHoc));
      return {
        columns: [
          { key: 'ma', label: 'Mã' },
          { key: 'hoTen', label: 'Họ tên' },
          { key: 'lop', label: 'Lớp' },
          { key: 'lanCuoiDiHoc', label: 'Lần cuối đi học' },
        ],
        rows,
      };
    }
  }
}
