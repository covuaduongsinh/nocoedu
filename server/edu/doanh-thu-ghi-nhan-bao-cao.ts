import type { AuthorizationContext } from '@nocobase/authorization/core';
import type { DatabaseManager } from '@nocobase/db';

import {
  MAX_REPORT_ROWS,
  policiesForAuthz,
  type EduReport,
  type ReportInputType,
} from './bao-cao.js';
import {
  obligationOf,
  segmentsOf,
  valueOfTakes,
  type PricedPackage,
} from './doanh-thu-ghi-nhan.js';
import { MAX_KPI_MONTHS, monthsFrom } from './kpi.js';
import { coachTimeline } from './moc-lop.js';
import { asText } from './names.js';
import {
  loadAllocations,
  MAX_ALLOCATION_BATCH,
  type SessionInfo,
} from './phan-bo-doc.js';
import { chunksOf, readAllRows, type Row } from './read-all.js';
import { todayVn } from './so-du.js';
import { ACTIVE_PAYMENT } from './thanh-toan.js';
import { eduError } from '../routes/edu-support.js';

/**
 * The two reports of D1-04b: `doanhThuGhiNhan` (revenue recognised by the session taught, by branch, class or coach) and
 * `hocPhiChuaDay` (tuition collected for sessions not taught yet). The prices come from `./doanh-thu-ghi-nhan.ts`, the
 * allocation of the sessions to the packages from `./phan-bo-doc.ts`.
 *
 * They need the tuition, package, ledger, attendance and session permissions (`view`), so a coach never gets one. The
 * packages come through the policy of the caller; the sessions of those packages are counted in the classes the
 * caller's `edu.buoiHoc` policy reaches. The coach dimension is for who sees every class (administrator, accountant): a
 * branch manager asking for it is refused. They are no basis for a coach's pay.
 */
const MAX_PACKAGES = 100_000;
const MAX_MONTHS = MAX_KPI_MONTHS;
const num = (value: unknown): number => Number(value);

const denied = () =>
  eduError(
    'PERMISSION_DENIED',
    'EDU_PERMISSION_DENIED',
    'This report is not allowed.',
  );

interface Reader {
  groupBy(input: unknown): Promise<Record<string, unknown>[]>;
}

/** One deduction of a package with the session it came from and what it is worth. */
export interface ValuedTake {
  readonly goiHocId: number;
  readonly ngay: string;
  readonly lopId: number;
  readonly buoiHocId: number;
  readonly soBuoi: number;
  readonly giaTri: number;
  readonly soBuoiChuaCoGia: number;
}

export interface PackageMoney {
  readonly goiHocId: number;
  readonly hocVienId: number;
  readonly ngayMua: string;
  readonly hieuLuc: boolean;
  /** Tuition collected, by the day of each payment (the money of an instalment still waiting counts). */
  readonly thu: readonly { readonly ngay: string; readonly soTien: number }[];
  /** Tuition collected before the payments the application holds (a debt entered for a package from Lark). */
  readonly daThuTruoc: number;
  readonly takes: readonly ValuedTake[];
}

interface Club {
  readonly packages: readonly PackageMoney[];
  /** The classes the caller may see, with their branch and default coach. */
  readonly classes: ReadonlyMap<
    number,
    { ten: string; coSoId: number; hlvId: string }
  >;
  readonly reachable: ReadonlySet<number>;
  readonly allClasses: number;
  readonly hlvOfSession: ReadonlyMap<number, string>;
  /** The main coach of a class on a day, from its dated log (E-07): a session with no teacher of its own is put on him. */
  readonly coachOn: (
    lopId: number,
    ngay: string,
    current: unknown,
  ) => string | null;
  readonly branchOfStudent: ReadonlyMap<number, number>;
}

/** Reads every package the caller may see with its instalments, payments and priced deductions. */
async function readClub(
  database: DatabaseManager,
  authz: AuthorizationContext,
): Promise<Club> {
  const need = async (resource: string, collection: string) => {
    const policy = (await policiesForAuthz(authz, resource, 'view'))[
      collection
    ];
    if (!policy) throw denied();
    return policy;
  };
  const packagePolicy = await need('edu.goiHoc', 'eduGoiHoc');
  await need('edu.soDu', 'eduSoDuNhatKy');
  await need('edu.diemDanh', 'eduDiemDanh');
  await need('edu.thanhToan', 'eduThanhToan');
  const sessionPolicy = await need('edu.buoiHoc', 'eduBuoiHoc');

  const q = database.connection().query;
  const policyRows = await readAllRows(
    database,
    'eduGoiHoc',
    packagePolicy,
    undefined,
    MAX_PACKAGES,
  );
  const ids = policyRows.map((row) => num(row.id));
  // Columns that are not permission fields are read by the ids the policy returned.
  const packageRows = new Map<number, Row>();
  const instalments = new Map<
    number,
    { soBuoi: number; hocPhi: number; trangThai: string }[]
  >();
  const payments = new Map<number, { ngay: string; soTien: number }[]>();
  for (const part of chunksOf(ids, 200)) {
    for (const row of await q
      .selectFrom('eduGoiHoc')
      .select([
        'id',
        'hocVienId',
        'soBuoi',
        'thanhTien',
        'ngayMua',
        'trangThai',
        'chiaDot',
        'daThuTruoc',
      ])
      .where('id', 'in', part)
      .execute())
      packageRows.set(num(row.id), row);
    for (const row of await q
      .selectFrom('eduDotThu')
      .select(['goiHocId', 'thuTu', 'soBuoi', 'hocPhi', 'trangThai'])
      .where('goiHocId', 'in', part)
      .orderBy('thuTu')
      .execute()) {
      const list = instalments.get(num(row.goiHocId)) ?? [];
      list.push({
        soBuoi: num(row.soBuoi),
        hocPhi: num(row.hocPhi),
        trangThai: asText(row.trangThai),
      });
      instalments.set(num(row.goiHocId), list);
    }
    for (const row of await q
      .selectFrom('eduThanhToan')
      .select(['goiHocId', 'soTien', 'tienSach', 'ngay'])
      .where('goiHocId', 'in', part)
      .where('trangThai', '=', ACTIVE_PAYMENT)
      .execute()) {
      const list = payments.get(num(row.goiHocId)) ?? [];
      list.push({
        ngay: asText(row.ngay),
        soTien: num(row.soTien) - num(row.tienSach || 0),
      });
      payments.set(num(row.goiHocId), list);
    }
  }

  const classRows = await q
    .selectFrom('eduLop')
    .select(['id', 'ten', 'coSoId', 'hlvId'])
    .execute();
  const classes = new Map(
    classRows.map((row) => [
      num(row.id),
      {
        ten: asText(row.ten),
        coSoId: num(row.coSoId),
        hlvId: asText(row.hlvId),
      },
    ]),
  );
  const reach = (await (
    database
      .repository('eduBuoiHoc')
      .withPolicy(sessionPolicy) as unknown as Reader
  ).groupBy({
    by: ['lopId'],
    aggregate: (a: { count: () => unknown }) => ({ n: a.count() }),
  })) as { lopId: unknown }[];
  const reachable = new Set(reach.map((row) => num(row.lopId)));

  const studentIds = [
    ...new Set([...packageRows.values()].map((row) => num(row.hocVienId))),
  ];
  const branchOfStudent = new Map<number, number>();
  for (const part of chunksOf(studentIds, 200))
    for (const row of await q
      .selectFrom('eduHocVien')
      .select(['id', 'coSoId'])
      .where('id', 'in', part)
      .execute())
      branchOfStudent.set(num(row.id), num(row.coSoId));

  const packages: PackageMoney[] = [];
  const sessionIds = new Set<number>();
  for (const part of chunksOf(studentIds, MAX_ALLOCATION_BATCH)) {
    const all = await loadAllocations(database, part, { kind: 'checked' });
    for (const [hocVienId, mine] of all) {
      for (const entry of mine.result.cacGoi) {
        const row =
          entry.goiHocId === null ? null : packageRows.get(entry.goiHocId);
        // A package the caller does not see, and a manual adjustment (a session with no price, counted nowhere here).
        if (!row) continue;
        const priced: PricedPackage = {
          soBuoi: entry.soBuoi,
          ...segmentsOf(
            {
              chiaDot: Boolean(row.chiaDot),
              soBuoi: num(row.soBuoi),
              thanhTien: num(row.thanhTien),
            },
            instalments.get(num(row.id)) ?? [],
          ),
        };
        const values = valueOfTakes(priced, entry.cacLanTru);
        const takes: ValuedTake[] = [];
        entry.cacLanTru.forEach((take, index) => {
          const info: SessionInfo | undefined =
            take.diemDanhId === null
              ? undefined
              : mine.sessions.get(take.diemDanhId);
          if (!info || !info.ngay) return;
          const value = values[index];
          sessionIds.add(info.buoiHocId);
          takes.push({
            goiHocId: num(row.id),
            ngay: info.ngay,
            lopId: info.lopId,
            buoiHocId: info.buoiHocId,
            soBuoi: value.soBuoi,
            giaTri: value.giaTri,
            soBuoiChuaCoGia: value.soBuoiChuaCoGia,
          });
        });
        packages.push({
          goiHocId: num(row.id),
          hocVienId,
          ngayMua: asText(row.ngayMua),
          hieuLuc: asText(row.trangThai) === 'hieu_luc',
          thu: payments.get(num(row.id)) ?? [],
          daThuTruoc: num(row.daThuTruoc || 0),
          takes,
        });
      }
    }
  }
  const hlvOfSession = new Map<number, string>();
  for (const part of chunksOf([...sessionIds], 200))
    for (const row of await q
      .selectFrom('eduBuoiHoc')
      .select(['id', 'hlvId'])
      .where('id', 'in', part)
      .execute())
      if (row.hlvId) hlvOfSession.set(num(row.id), asText(row.hlvId));
  return {
    packages,
    classes,
    reachable,
    allClasses: classes.size,
    hlvOfSession,
    coachOn: await coachTimeline(q, [...classes.keys()]),
    branchOfStudent,
  };
}

/**
 * The revenue recognised by month and branch (`'YYYY-MM|coSoId'`), for the "Ghi nhận" column of the revenue report;
 * `null` when the caller lacks a permission the allocation needs (the column is then empty, the report still works).
 */
export async function recognisedByMonthAndBranch(
  database: DatabaseManager,
  authz: AuthorizationContext,
  from: string,
  to: string,
): Promise<Map<string, number> | null> {
  let club: Club;
  try {
    club = await readClub(database, authz);
  } catch {
    return null;
  }
  const out = new Map<string, number>();
  for (const pack of club.packages)
    for (const take of pack.takes) {
      const thang = take.ngay.slice(0, 7);
      const lop = club.classes.get(take.lopId);
      if (thang < from || thang > to || !lop || !club.reachable.has(take.lopId))
        continue;
      const key = `${thang}|${lop.coSoId}`;
      out.set(key, (out.get(key) ?? 0) + take.giaTri);
    }
  return out;
}

const monthOf = (month: string, back: number): string => {
  let [year, number] = month.split('-').map(Number) as [number, number];
  number -= back;
  while (number < 1) {
    number += 12;
    year -= 1;
  }
  return `${year}-${String(number).padStart(2, '0')}`;
};

/** `doanhThuGhiNhan {tuThang, denThang, nhom: coSo | lop | hlv}`. */
export async function recognisedRevenueReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
): Promise<EduReport> {
  const today = todayVn();
  const to = input.denThang ?? today.slice(0, 7);
  const from = input.tuThang ?? monthOf(to, 11);
  if (from > to || monthsFrom(from, to).length > MAX_MONTHS) {
    throw eduError(
      'INVALID_ARGUMENT',
      'EDU_KPI_RANGE',
      `Ask for at most ${MAX_MONTHS} months, the first before the last.`,
      'tuThang',
    );
  }
  const nhom = input.nhom ?? 'coSo';
  const club = await readClub(database, authz);
  // The coach dimension is for who sees every class; a manager of some branches is refused.
  if (nhom === 'hlv' && club.reachable.size < club.allClasses) throw denied();

  const q = database.connection().query;
  const cells = new Map<
    string,
    {
      thang: string;
      key: string;
      ghiNhan: number;
      soBuoi: number;
      chua: number;
    }
  >();
  for (const pack of club.packages)
    for (const take of pack.takes) {
      const thang = take.ngay.slice(0, 7);
      if (thang < from || thang > to || !club.reachable.has(take.lopId))
        continue;
      const lop = club.classes.get(take.lopId);
      if (!lop) continue;
      if (input.coSoId && lop.coSoId !== input.coSoId) continue;
      const key =
        nhom === 'coSo'
          ? String(lop.coSoId)
          : nhom === 'lop'
            ? String(take.lopId)
            : (club.hlvOfSession.get(take.buoiHocId) ??
              club.coachOn(take.lopId, take.ngay, lop.hlvId) ??
              '');
      const id = `${thang}|${key}`;
      const cell = cells.get(id) ?? {
        thang,
        key,
        ghiNhan: 0,
        soBuoi: 0,
        chua: 0,
      };
      cell.ghiNhan += take.giaTri;
      cell.soBuoi += take.soBuoi;
      cell.chua += take.soBuoiChuaCoGia;
      cells.set(id, cell);
    }
  if (cells.size > MAX_REPORT_ROWS) {
    throw eduError(
      'FAILED_PRECONDITION',
      'EDU_REPORT_TOO_LARGE',
      'The report covers too many records. Narrow it to one branch or a shorter span.',
    );
  }
  const labels = new Map<string, string>();
  const keys = [...new Set([...cells.values()].map((cell) => cell.key))];
  if (nhom === 'coSo')
    for (const part of chunksOf(keys.map(Number), 200))
      for (const row of await q
        .selectFrom('eduCoSo')
        .select(['id', 'ten'])
        .where('id', 'in', part)
        .execute())
        labels.set(String(row.id), asText(row.ten));
  else if (nhom === 'lop')
    for (const key of keys)
      labels.set(key, club.classes.get(Number(key))?.ten ?? '');
  else
    for (const part of chunksOf(
      keys.filter((key) => key !== ''),
      200,
    ))
      for (const row of await q
        .selectFrom('user')
        .select(['id', 'name'])
        .where('id', 'in', part)
        .execute())
        labels.set(asText(row.id), asText(row.name));
  const rows = [...cells.values()]
    .map((cell) => ({
      thang: cell.thang,
      nhom: labels.get(cell.key) ?? '',
      ghiNhan: cell.ghiNhan,
      soBuoi: cell.soBuoi,
      soBuoiChuaCoGia: cell.chua,
    }))
    .sort(
      (a, b) =>
        a.thang.localeCompare(b.thang) || a.nhom.localeCompare(b.nhom, 'vi'),
    );
  return {
    columns: [
      { key: 'thang', label: 'Tháng' },
      {
        key: 'nhom',
        label:
          nhom === 'coSo'
            ? 'Cơ sở'
            : nhom === 'lop'
              ? 'Lớp'
              : 'Huấn luyện viên',
      },
      { key: 'ghiNhan', label: 'Doanh thu ghi nhận (đồng)' },
      { key: 'soBuoi', label: 'Số buổi đã dạy' },
      { key: 'soBuoiChuaCoGia', label: 'Buổi chưa rõ giá' },
    ],
    rows,
  };
}

/** `hocPhiChuaDay {denNgay}`: tuition collected for the sessions not taught yet on that day, by branch. */
export async function unearnedTuitionReport(
  database: DatabaseManager,
  authz: AuthorizationContext,
  input: ReportInputType,
): Promise<EduReport> {
  const day = input.denNgay ?? todayVn();
  const club = await readClub(database, authz);
  const q = database.connection().query;
  const perBranch = new Map<number, { goi: number; nghiaVu: number }>();
  for (const pack of club.packages) {
    if (!pack.hieuLuc || pack.ngayMua > day) continue;
    const collected =
      pack.daThuTruoc +
      pack.thu
        .filter((payment) => payment.ngay <= day)
        .reduce((sum, payment) => sum + payment.soTien, 0);
    const taught = pack.takes
      .filter((take) => take.ngay <= day)
      .reduce((sum, take) => sum + take.giaTri, 0);
    const owed = obligationOf(collected, taught);
    if (owed <= 0) continue;
    const coSoId = club.branchOfStudent.get(pack.hocVienId) ?? 0;
    if (input.coSoId && coSoId !== input.coSoId) continue;
    const cell = perBranch.get(coSoId) ?? { goi: 0, nghiaVu: 0 };
    cell.goi += 1;
    cell.nghiaVu += owed;
    perBranch.set(coSoId, cell);
  }
  const names = new Map<number, string>();
  for (const part of chunksOf([...perBranch.keys()].filter(Boolean), 200))
    for (const row of await q
      .selectFrom('eduCoSo')
      .select(['id', 'ten'])
      .where('id', 'in', part)
      .execute())
      names.set(num(row.id), asText(row.ten));
  const rows = [...perBranch.entries()]
    .map(([id, cell]) => ({
      coSo: names.get(id) ?? '',
      soGoi: cell.goi,
      nghiaVu: cell.nghiaVu,
    }))
    .sort((a, b) => a.coSo.localeCompare(b.coSo, 'vi'));
  const all = rows.reduce(
    (sum, row) => ({
      soGoi: sum.soGoi + row.soGoi,
      nghiaVu: sum.nghiaVu + row.nghiaVu,
    }),
    { soGoi: 0, nghiaVu: 0 },
  );
  return {
    columns: [
      { key: 'coSo', label: 'Cơ sở' },
      { key: 'soGoi', label: 'Số gói còn buổi chưa dạy' },
      { key: 'nghiaVu', label: 'Học phí đã thu cho buổi chưa dạy (đồng)' },
    ],
    rows: [{ coSo: 'Tất cả cơ sở', ...all }, ...rows],
  };
}
