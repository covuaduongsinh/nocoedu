import type {
  DatabaseConnection,
  DatabaseManager,
  RepositoryPolicy,
} from '@nocobase/db';
import { buildFilter } from '@nocobase/repository-input';

import {
  parseFlexibleDateText,
  type LarkBaseAttendanceRow,
} from '../../shared/edu-lark-base.js';
import type { BalanceBand } from '../../shared/edu-phieu-bao.js';
import { lockSessionRule, saveAttendanceRow } from './balance.js';
import { balanceBand } from './can-thu.js';
import { anyOf, anyOfText } from './filters.js';
import { nameKey } from './import-csv.js';
import { mindfulnessScore } from './lark/chuan-hoa.js';
import { attendanceFromCode } from './lark/diem-danh.js';
import { CONTENT_FIELDS } from './luu-buoi.js';
import { asText } from './names.js';
import { chunksOf, readAllRows } from './read-all.js';
import {
  asBoolean,
  ATTENDANCE_STATUSES,
  isCalendarDay,
  sessionsToDeduct,
  todayVn,
  unexcusedAbsenceDeductsOn,
  weekdayOf,
  type AttendanceStatus,
} from './so-du.js';

export const MAX_LARK_BASE_ROWS = 5_000;
const MAX_NOTE_LEN = 500;
const MAX_CONTENT_LEN = 2_000;

export type LarkBaseRowStatus = 'moi' | 'cap_nhat' | 'bo_qua' | 'loi';

export interface LarkBaseDiffItem {
  readonly truong:
    | 'trangThai'
    | 'daLamBtvn'
    | 'yThucDiem'
    | 'nhanXet'
    | 'keHoachDay'
    | 'kienThucMoi'
    | 'giaoBtvn'
    | 'keHoachBuoiSau';
  readonly truoc: string | null;
  readonly sau: string | null;
}

export interface LarkBasePreviewRow {
  readonly recordId: string;
  readonly phanLoai: LarkBaseRowStatus;
  readonly maLoi: string | null;
  readonly lyDoBoQua: string | null;
  readonly ngay: string | null;
  readonly lopId: number | null;
  readonly lopMa: string | null;
  readonly lopTen: string | null;
  readonly lopTenNguon: string | null;
  readonly hocVienId: number | null;
  readonly hocVienMa: string | null;
  readonly hocVienTen: string | null;
  readonly hocVienTenNguon: string | null;
  readonly buoiHocId: number | null;
  readonly buoiMoi: boolean;
  readonly trangThai: AttendanceStatus | null;
  readonly daLamBtvn: boolean;
  readonly daLamBtvnTrong: boolean;
  readonly yThucDiem: number | null;
  readonly nhanXet: string | null;
  readonly keHoachDay: string | null;
  readonly kienThucMoi: string | null;
  readonly giaoBtvn: string | null;
  readonly keHoachBuoiSau: string | null;
  readonly soBuoiTruHienTai: number;
  readonly soBuoiTruMoi: number;
  /** Positive increases student's balance; negative deducts from student's balance. */
  readonly thayDoiSoBuoi: number;
  readonly khacBiet: readonly LarkBaseDiffItem[];
  /** True when the stored comment is the Lark "Ghi chú" an earlier import put there by mistake: the commit clears it. */
  readonly suaGhiChuNham?: boolean;
}

export interface LarkBaseBalanceImpact {
  readonly hocVienId: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly lopTen: string | null;
  readonly soBuoiTruoc: number;
  readonly thayDoi: number;
  readonly soBuoiSau: number;
  readonly canhBao: BalanceBand;
}

export interface LarkBasePreviewSummary {
  readonly tongDong: number;
  readonly moi: number;
  readonly capNhat: number;
  readonly boQua: number;
  readonly loi: number;
  readonly buoiMoi: number;
  readonly soHocVienDoiSoDu: number;
}

export interface LarkBasePreviewResult {
  readonly baseTen: string;
  readonly bangTen: string;
  readonly capNhatDongLark: boolean;
  readonly tongKet: LarkBasePreviewSummary;
  readonly cacDong: readonly LarkBasePreviewRow[];
  readonly tacDongSoDu: readonly LarkBaseBalanceImpact[];
}

export interface LarkBaseCommitResult {
  readonly buoiDaTao: number;
  readonly diemDanhMoi: number;
  readonly diemDanhCapNhat: number;
  readonly boQua: number;
  readonly loi: number;
  readonly hocVienDoiSoDu: number;
  readonly tuNgay: string | null;
  readonly denNgay: string | null;
}

export interface LarkBasePolicies {
  readonly coSo: RepositoryPolicy;
  readonly lop: RepositoryPolicy;
  readonly hocVien: RepositoryPolicy;
  readonly buoiHocView: RepositoryPolicy;
  readonly buoiHocManage: RepositoryPolicy;
  readonly diemDanhView: RepositoryPolicy;
  readonly diemDanhRecord: RepositoryPolicy;
}

interface ScopedBranch {
  readonly id: number;
  readonly truBuoiVangCoPhep: boolean;
  readonly truVangKhongPhepTuNgay: string | null;
}

interface ScopedClass {
  readonly id: number;
  readonly ma: string;
  readonly ten: string;
  readonly coSoId: number;
  readonly hlvId: string | null;
  readonly externalId: string | null;
}

interface ScopedStudent {
  readonly id: number;
  readonly ma: string;
  readonly hoTen: string;
  readonly lopId: number | null;
  readonly coSoId: number;
  readonly soBuoiConLai: number;
  readonly externalId: string | null;
  readonly externalCode: string | null;
}

interface ScopedSession {
  readonly id: number;
  readonly lopId: number;
  readonly ngay: string;
  readonly gioBatDau: string;
  readonly trangThai: string;
  readonly externalId: string | null;
  readonly truVangCoPhep: boolean | null;
  readonly truVangKhongPhep: boolean | null;
  readonly keHoachDay: string | null;
  readonly kienThucMoi: string | null;
  readonly giaoBtvn: string | null;
  readonly keHoachBuoiSau: string | null;
}

interface ScopedAttendance {
  readonly id: number;
  readonly buoiHocId: number;
  readonly hocVienId: number;
  readonly trangThai: AttendanceStatus;
  readonly daLamBtvn: boolean;
  readonly nhanXet: string | null;
  readonly soBuoiDaTru: number;
  readonly externalId: string | null;
  readonly yThucDiem: number | null;
  readonly tinhVaoSoDu: boolean;
}

interface ScopedSchedule {
  readonly lopId: number;
  readonly thu: number;
  readonly gioBatDau: string;
  readonly gioKetThuc: string;
}

interface ScopedHoliday {
  readonly coSoId: number | null;
  readonly tuNgay: string;
  readonly denNgay: string;
}

interface ScopedSnapshot {
  readonly branchesById: ReadonlyMap<number, ScopedBranch>;
  readonly classesById: ReadonlyMap<number, ScopedClass>;
  readonly classesByExternalId: ReadonlyMap<string, ScopedClass>;
  readonly classesByName: ReadonlyMap<string, readonly ScopedClass[]>;
  readonly studentsById: ReadonlyMap<number, ScopedStudent>;
  readonly studentsByExternalId: ReadonlyMap<string, ScopedStudent>;
  readonly studentsByExternalCode: ReadonlyMap<string, ScopedStudent>;
  readonly studentsByClassNameKey: ReadonlyMap<
    string,
    readonly ScopedStudent[]
  >;
  readonly studentsByNameKey: ReadonlyMap<string, readonly ScopedStudent[]>;
  readonly schedulesByClass: ReadonlyMap<number, readonly ScopedSchedule[]>;
  readonly sessionsByClassDay: ReadonlyMap<string, ScopedSession>;
  readonly attendanceByPair: ReadonlyMap<string, ScopedAttendance>;
  readonly attendanceByExternalId: ReadonlyMap<string, ScopedAttendance>;
  readonly holidays: readonly ScopedHoliday[];
  readonly lockedMonths: ReadonlySet<string>;
}

const pairKey = (a: number, b: string | number): string => `${a}|${b}`;

const cleanText = (
  raw: string | null | undefined,
  maxLen: number,
): string | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.normalize('NFC').trim();
  return trimmed === '' ? null : trimmed.slice(0, maxLen);
};

const LABEL_TO_STATUS: Readonly<Record<string, AttendanceStatus>> = {
  co_mat: 'co_mat',
  'có mặt': 'co_mat',
  'co mat': 'co_mat',
  vang_co_phep: 'vang_co_phep',
  'vắng có phép': 'vang_co_phep',
  'vang co phep': 'vang_co_phep',
  vang_khong_phep: 'vang_khong_phep',
  'vắng không phép': 'vang_khong_phep',
  'vang khong phep': 'vang_khong_phep',
  hoc_bu: 'hoc_bu',
  'học bù': 'hoc_bu',
  'hoc bu': 'hoc_bu',
  hoc_thu: 'hoc_thu',
  'học thử': 'hoc_thu',
  'hoc thu': 'hoc_thu',
  tang: 'tang',
  tặng: 'tang',
  'buổi tặng': 'tang',
  'buoi tang': 'tang',
};

export function parseLarkAttendanceStatus(
  raw: string | number | boolean | null | undefined,
): AttendanceStatus | null {
  if (raw === null || raw === undefined) return null;
  const fromLark = attendanceFromCode(raw);
  if (fromLark.ok) return fromLark.value;
  const key = String(raw)
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, ' ');
  if ((ATTENDANCE_STATUSES as readonly string[]).includes(key)) {
    return key as AttendanceStatus;
  }
  return LABEL_TO_STATUS[key] ?? null;
}

export function parseHomeworkFlag(
  raw: string | number | boolean | null | undefined,
): { value: boolean; empty: boolean } {
  if (raw === null || raw === undefined) return { value: false, empty: true };
  if (typeof raw === 'boolean') return { value: raw, empty: false };
  if (typeof raw === 'number') {
    return { value: raw === 1, empty: false };
  }
  const key = raw.normalize('NFC').trim().toLowerCase();
  if (key === '') return { value: false, empty: true };
  if (
    key === '1' ||
    key === 'true' ||
    key === 'có' ||
    key === 'co' ||
    key === 'đã làm' ||
    key === 'da lam' ||
    key === 'x'
  ) {
    return { value: true, empty: false };
  }
  return { value: false, empty: false };
}

type DbLike = DatabaseManager | DatabaseConnection;
type Query = ReturnType<DatabaseManager['connection']>['query'];

function queryOf(db: DbLike): Query {
  return 'connection' in db ? db.connection().query : db.query;
}

async function selectByIds(
  q: Query,
  table: string,
  ids: readonly number[],
  columns: readonly string[],
): Promise<Map<number, Record<string, unknown>>> {
  const out = new Map<number, Record<string, unknown>>();
  for (const part of chunksOf([...new Set(ids)], 200)) {
    if (part.length === 0) continue;
    const rows = await q
      .selectFrom(table)
      .select(['id', ...columns])
      .where('id', 'in', part)
      .execute();
    for (const row of rows) {
      out.set(Number(row.id), row);
    }
  }
  return out;
}

async function loadScopedSnapshot(
  db: DbLike,
  policies: LarkBasePolicies,
  inputRows: readonly LarkBaseAttendanceRow[],
): Promise<ScopedSnapshot> {
  const q = queryOf(db);

  // 1. Read visible branches, classes, and students sequentially so a PostgreSQL transaction connection is never shared concurrently.
  const branchRows = await readAllRows(
    db,
    'eduCoSo',
    policies.coSo,
    undefined,
    2_000,
  );
  const classRows = await readAllRows(
    db,
    'eduLop',
    policies.lop,
    undefined,
    2_000,
  );
  const studentRows = await readAllRows(
    db,
    'eduHocVien',
    policies.hocVien,
    undefined,
    10_000,
  );

  const branchesById = new Map<number, ScopedBranch>();
  for (const row of branchRows) {
    const id = Number(row.id);
    branchesById.set(id, {
      id,
      truBuoiVangCoPhep: asBoolean(row.truBuoiVangCoPhep),
      truVangKhongPhepTuNgay: row.truVangKhongPhepTuNgay
        ? asText(row.truVangKhongPhepTuNgay)
        : null,
    });
  }

  const classIds = classRows.map((r) => Number(r.id));
  const studentIds = studentRows.map((r) => Number(r.id));

  // Fetch non-permission external identifiers ONLY for visible IDs.
  const classExtras = await selectByIds(q, 'eduLop', classIds, ['externalId']);
  const studentExtras = await selectByIds(q, 'eduHocVien', studentIds, [
    'externalId',
    'externalCode',
  ]);

  const classesById = new Map<number, ScopedClass>();
  const classesByExternalId = new Map<string, ScopedClass>();
  const classesByName = new Map<string, ScopedClass[]>();
  for (const row of classRows) {
    const id = Number(row.id);
    const ext = classExtras.get(id)?.externalId;
    const item: ScopedClass = {
      id,
      ma: asText(row.ma),
      ten: asText(row.ten),
      coSoId: Number(row.coSoId),
      hlvId: row.hlvId ? asText(row.hlvId) : null,
      externalId: ext ? asText(ext) : null,
    };
    classesById.set(id, item);
    if (item.externalId) classesByExternalId.set(item.externalId, item);
    const key = nameKey(item.ten);
    const list = classesByName.get(key) ?? [];
    list.push(item);
    classesByName.set(key, list);
  }

  const studentsById = new Map<number, ScopedStudent>();
  const studentsByExternalId = new Map<string, ScopedStudent>();
  const studentsByExternalCode = new Map<string, ScopedStudent>();
  const studentsByClassNameKey = new Map<string, ScopedStudent[]>();
  const studentsByNameKey = new Map<string, ScopedStudent[]>();

  for (const row of studentRows) {
    const id = Number(row.id);
    const extra = studentExtras.get(id);
    const item: ScopedStudent = {
      id,
      ma: asText(row.ma),
      hoTen: asText(row.hoTen),
      lopId:
        row.lopId === null || row.lopId === undefined
          ? null
          : Number(row.lopId),
      coSoId: Number(row.coSoId),
      soBuoiConLai: Number(row.soBuoiConLai ?? 0),
      externalId: extra?.externalId ? asText(extra.externalId) : null,
      externalCode: extra?.externalCode ? asText(extra.externalCode) : null,
    };
    studentsById.set(id, item);
    if (item.externalId) studentsByExternalId.set(item.externalId, item);
    if (item.externalCode) {
      studentsByExternalCode.set(item.externalCode.trim().toLowerCase(), item);
    }
    const nk = nameKey(item.hoTen);
    const allList = studentsByNameKey.get(nk) ?? [];
    allList.push(item);
    studentsByNameKey.set(nk, allList);
    if (item.lopId !== null) {
      const ck = pairKey(item.lopId, nk);
      const classList = studentsByClassNameKey.get(ck) ?? [];
      classList.push(item);
      studentsByClassNameKey.set(ck, classList);
    }
  }

  // Schedules for visible classes (used when creating missing sessions).
  const schedulesByClass = new Map<number, ScopedSchedule[]>();
  for (const part of chunksOf(classIds, 200)) {
    if (part.length === 0) continue;
    const rows = await q
      .selectFrom('eduLopLich')
      .select(['lopId', 'thu', 'gioBatDau', 'gioKetThuc'])
      .where('lopId', 'in', part)
      .execute();
    for (const row of rows) {
      const lopId = Number(row.lopId);
      const list = schedulesByClass.get(lopId) ?? [];
      list.push({
        lopId,
        thu: Number(row.thu),
        gioBatDau: asText(row.gioBatDau),
        gioKetThuc: asText(row.gioKetThuc),
      });
      schedulesByClass.set(lopId, list);
    }
  }

  // Only load existing sessions for dates that appear in the input rows (and within caller's scope).
  const wantedDates = [
    ...new Set(
      inputRows
        .map((r) => (r.ngay ? parseFlexibleDateText(r.ngay) : null))
        .filter((d): d is string => Boolean(d && isCalendarDay(d))),
    ),
  ];

  const visibleSessions: Record<string, unknown>[] = [];
  for (const dateChunk of chunksOf(wantedDates, 200)) {
    if (dateChunk.length === 0) continue;
    const rows = await readAllRows(
      db,
      'eduBuoiHoc',
      policies.buoiHocView,
      buildFilter((f) => anyOfText(f, 'ngay', dateChunk)),
      10_000,
    );
    visibleSessions.push(...rows);
  }

  const sessionIds = visibleSessions.map((r) => Number(r.id));
  const sessionExtras = await selectByIds(q, 'eduBuoiHoc', sessionIds, [
    'externalId',
    'truVangCoPhep',
    'truVangKhongPhep',
    ...CONTENT_FIELDS,
  ]);

  const sessionsByClassDay = new Map<string, ScopedSession>();
  for (const row of visibleSessions) {
    const id = Number(row.id);
    const extra = sessionExtras.get(id);
    const session: ScopedSession = {
      id,
      lopId: Number(row.lopId),
      ngay: asText(row.ngay),
      gioBatDau: asText(row.gioBatDau),
      trangThai: asText(row.trangThai),
      externalId: extra?.externalId ? asText(extra.externalId) : null,
      truVangCoPhep:
        extra?.truVangCoPhep === null || extra?.truVangCoPhep === undefined
          ? null
          : asBoolean(extra.truVangCoPhep),
      truVangKhongPhep:
        extra?.truVangKhongPhep === null ||
        extra?.truVangKhongPhep === undefined
          ? null
          : asBoolean(extra.truVangKhongPhep),
      keHoachDay: extra?.keHoachDay ? asText(extra.keHoachDay) : null,
      kienThucMoi: extra?.kienThucMoi ? asText(extra.kienThucMoi) : null,
      giaoBtvn: extra?.giaoBtvn ? asText(extra.giaoBtvn) : null,
      keHoachBuoiSau: extra?.keHoachBuoiSau
        ? asText(extra.keHoachBuoiSau)
        : null,
    };
    const key = pairKey(session.lopId, session.ngay);
    const prev = sessionsByClassDay.get(key);
    // Prefer a Lark-imported session or non-cancelled session if multiple exist on the same day.
    if (
      !prev ||
      (prev.trangThai === 'da_huy' && session.trangThai !== 'da_huy') ||
      (!prev.externalId && session.externalId)
    ) {
      sessionsByClassDay.set(key, session);
    }
  }

  // Load existing attendance rows for those visible sessions AND any matching incoming externalIds.
  const attendanceByPair = new Map<string, ScopedAttendance>();
  const attendanceByExternalId = new Map<string, ScopedAttendance>();
  const visibleAttRows: Record<string, unknown>[] = [];
  for (const sessChunk of chunksOf(sessionIds, 200)) {
    if (sessChunk.length === 0) continue;
    const rows = await readAllRows(
      db,
      'eduDiemDanh',
      policies.diemDanhView,
      anyOf('buoiHocId', sessChunk),
      20_000,
    );
    visibleAttRows.push(...rows);
  }
  const attIds = visibleAttRows.map((r) => Number(r.id));
  const attExtras = await selectByIds(q, 'eduDiemDanh', attIds, [
    'externalId',
    'yThucDiem',
    'tinhVaoSoDu',
  ]);
  for (const row of visibleAttRows) {
    const id = Number(row.id);
    const extra = attExtras.get(id);
    const att: ScopedAttendance = {
      id,
      buoiHocId: Number(row.buoiHocId),
      hocVienId: Number(row.hocVienId),
      trangThai: asText(row.trangThai) as AttendanceStatus,
      daLamBtvn: asBoolean(row.daLamBtvn),
      nhanXet: row.nhanXet ? asText(row.nhanXet) : null,
      soBuoiDaTru: Number(row.soBuoiDaTru ?? 0),
      externalId: extra?.externalId ? asText(extra.externalId) : null,
      yThucDiem:
        extra?.yThucDiem === null || extra?.yThucDiem === undefined
          ? null
          : Number(extra.yThucDiem),
      tinhVaoSoDu:
        extra?.tinhVaoSoDu === null || extra?.tinhVaoSoDu === undefined
          ? true
          : asBoolean(extra.tinhVaoSoDu),
    };
    attendanceByPair.set(pairKey(att.buoiHocId, att.hocVienId), att);
    if (att.externalId) attendanceByExternalId.set(att.externalId, att);
  }

  // Also check if any incoming recordId already exists in eduDiemDanh on another session (to prevent unique collision).
  const incomingRecIds = [
    ...new Set(
      inputRows
        .map((r) => r.recordId)
        .filter((id) => id && !attendanceByExternalId.has(id)),
    ),
  ];
  for (const idChunk of chunksOf(incomingRecIds, 200)) {
    if (idChunk.length === 0) continue;
    const found = await q
      .selectFrom('eduDiemDanh')
      .select([
        'id',
        'buoiHocId',
        'hocVienId',
        'externalId',
        'trangThai',
        'daLamBtvn',
        'nhanXet',
        'soBuoiDaTru',
        'yThucDiem',
        'tinhVaoSoDu',
      ])
      .where('externalId', 'in', idChunk)
      .execute();
    for (const row of found) {
      const ext = row.externalId ? asText(row.externalId) : null;
      if (!ext) continue;
      // Only expose full details if student is in caller's scope; otherwise still reserve the externalId key.
      attendanceByExternalId.set(ext, {
        id: Number(row.id),
        buoiHocId: Number(row.buoiHocId),
        hocVienId: Number(row.hocVienId),
        trangThai: asText(row.trangThai) as AttendanceStatus,
        daLamBtvn: asBoolean(row.daLamBtvn),
        nhanXet: row.nhanXet ? asText(row.nhanXet) : null,
        soBuoiDaTru: Number(row.soBuoiDaTru ?? 0),
        externalId: ext,
        yThucDiem:
          row.yThucDiem === null || row.yThucDiem === undefined
            ? null
            : Number(row.yThucDiem),
        tinhVaoSoDu:
          row.tinhVaoSoDu === null || row.tinhVaoSoDu === undefined
            ? true
            : asBoolean(row.tinhVaoSoDu),
      });
    }
  }

  // Load active holidays and locked payroll periods so preview flags every row `lockSessionRule` would refuse.
  const holidayRows = await q
    .selectFrom('eduNgayNghi')
    .select(['coSoId', 'tuNgay', 'denNgay'])
    .where('trangThai', '=', 'hieu_luc')
    .execute();
  const holidays: ScopedHoliday[] = holidayRows.map((row) => ({
    coSoId:
      row.coSoId === null || row.coSoId === undefined
        ? null
        : Number(row.coSoId),
    tuNgay: asText(row.tuNgay).slice(0, 10),
    denNgay: asText(row.denNgay).slice(0, 10),
  }));

  const lockedPeriodRows = await q
    .selectFrom('eduKyLuong')
    .select(['thang'])
    .where('moLuc', 'is', null)
    .execute();
  const lockedMonths = new Set<string>(
    lockedPeriodRows.map((row) => asText(row.thang).slice(0, 7)),
  );

  return {
    branchesById,
    classesById,
    classesByExternalId,
    classesByName,
    studentsById,
    studentsByExternalId,
    studentsByExternalCode,
    studentsByClassNameKey,
    studentsByNameKey,
    schedulesByClass,
    sessionsByClassDay,
    attendanceByPair,
    attendanceByExternalId,
    holidays,
    lockedMonths,
  };
}

function matchClass(
  snap: ScopedSnapshot,
  row: LarkBaseAttendanceRow,
): { ok: true; lop: ScopedClass } | { ok: false; code: string } {
  if (row.lopRecId) {
    const byExt = snap.classesByExternalId.get(row.lopRecId);
    if (byExt) return { ok: true, lop: byExt };
  }
  if (row.lopTen) {
    const matches = snap.classesByName.get(nameKey(row.lopTen)) ?? [];
    if (matches.length === 1 && matches[0])
      return { ok: true, lop: matches[0] };
    if (matches.length > 1) return { ok: false, code: 'AMBIGUOUS_CLASS' };
  }
  return { ok: false, code: 'UNKNOWN_CLASS' };
}

function matchStudent(
  snap: ScopedSnapshot,
  row: LarkBaseAttendanceRow,
  lopId: number,
): { ok: true; student: ScopedStudent } | { ok: false; code: string } {
  if (row.hocVienRecId) {
    const byExt = snap.studentsByExternalId.get(row.hocVienRecId);
    if (byExt) return { ok: true, student: byExt };
  }
  if (row.hocVienMa) {
    const byCode = snap.studentsByExternalCode.get(
      row.hocVienMa.trim().toLowerCase(),
    );
    if (byCode) return { ok: true, student: byCode };
  }
  if (row.hocVienTen) {
    const nk = nameKey(row.hocVienTen);
    const inClass = snap.studentsByClassNameKey.get(pairKey(lopId, nk)) ?? [];
    if (inClass.length === 1 && inClass[0])
      return { ok: true, student: inClass[0] };
    if (inClass.length > 1) return { ok: false, code: 'AMBIGUOUS_STUDENT' };

    const all = snap.studentsByNameKey.get(nk) ?? [];
    if (all.length === 1 && all[0]) return { ok: true, student: all[0] };
    if (all.length > 1) return { ok: false, code: 'AMBIGUOUS_STUDENT' };
  }
  return { ok: false, code: 'UNKNOWN_STUDENT' };
}

function sessionRuleFor(
  branch: ScopedBranch | undefined,
  session: ScopedSession | undefined,
  ngay: string,
  env: Readonly<Record<string, string | undefined>>,
): { excusedDeducts: boolean; unexcusedDeducts: boolean } {
  const excusedDeducts =
    session?.truVangCoPhep !== null && session?.truVangCoPhep !== undefined
      ? session.truVangCoPhep
      : Boolean(branch?.truBuoiVangCoPhep);
  const unexcusedDeducts =
    session?.truVangKhongPhep !== null &&
    session?.truVangKhongPhep !== undefined
      ? session.truVangKhongPhep
      : unexcusedAbsenceDeductsOn(ngay, branch?.truVangKhongPhepTuNgay, env);
  return { excusedDeducts, unexcusedDeducts };
}

function buildDiff(
  existing: ScopedAttendance,
  session: ScopedSession | undefined,
  incoming: {
    trangThai: AttendanceStatus;
    daLamBtvn: boolean;
    daLamBtvnTrong: boolean;
    yThucDiem: number | null;
    nhanXet: string | null;
    keHoachDay: string | null;
    kienThucMoi: string | null;
    giaoBtvn: string | null;
    keHoachBuoiSau: string | null;
  },
  suaGhiChuNham: boolean,
): LarkBaseDiffItem[] {
  const diffs: LarkBaseDiffItem[] = [];
  if (existing.trangThai !== incoming.trangThai) {
    diffs.push({
      truong: 'trangThai',
      truoc: existing.trangThai,
      sau: incoming.trangThai,
    });
  }
  if (!incoming.daLamBtvnTrong && existing.daLamBtvn !== incoming.daLamBtvn) {
    diffs.push({
      truong: 'daLamBtvn',
      truoc: existing.daLamBtvn ? '1' : '0',
      sau: incoming.daLamBtvn ? '1' : '0',
    });
  }
  if (
    incoming.yThucDiem !== null &&
    existing.yThucDiem !== incoming.yThucDiem
  ) {
    diffs.push({
      truong: 'yThucDiem',
      truoc: existing.yThucDiem === null ? null : String(existing.yThucDiem),
      sau: String(incoming.yThucDiem),
    });
  }
  if (
    suaGhiChuNham ||
    (incoming.nhanXet !== null && existing.nhanXet !== incoming.nhanXet)
  ) {
    diffs.push({
      truong: 'nhanXet',
      truoc: existing.nhanXet,
      sau: incoming.nhanXet,
    });
  }
  if (session) {
    for (const field of CONTENT_FIELDS) {
      const nextVal = incoming[field];
      const prevVal = session[field];
      if (nextVal !== null && prevVal !== nextVal) {
        diffs.push({ truong: field, truoc: prevVal, sau: nextVal });
      }
    }
  }
  return diffs;
}

/**
 * Pure read-only preview of importing attendance rows extracted from a `.base` file.
 * Reads strictly through the caller's authorized policies and writes nothing to the database.
 */
export async function previewLarkBaseAttendance(
  db: DbLike,
  policies: LarkBasePolicies,
  input: {
    readonly baseTen: string;
    readonly bangTen: string;
    readonly capNhatDongLark: boolean;
    readonly dong: readonly LarkBaseAttendanceRow[];
  },
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<{
  readonly result: LarkBasePreviewResult;
  readonly snapshot: ScopedSnapshot;
}> {
  const snapshot = await loadScopedSnapshot(db, policies, input.dong);

  const seenPairs = new Set<string>();
  const newSessionKeys = new Set<string>();
  const cacDong: LarkBasePreviewRow[] = [];

  for (const raw of input.dong) {
    const ngay = raw.ngay ? parseFlexibleDateText(raw.ngay) : null;
    const trangThai = parseLarkAttendanceStatus(raw.coMatRaw);
    const hw = parseHomeworkFlag(raw.lamBtvnRaw);
    const yThucDiem =
      raw.yThucRaw !== null && raw.yThucRaw !== undefined
        ? mindfulnessScore(raw.yThucRaw)
        : null;
    const nhanXet = cleanText(raw.nhanXet, MAX_NOTE_LEN);
    const ghiChu = cleanText(raw.ghiChu, MAX_NOTE_LEN);
    const keHoachDay = cleanText(raw.keHoachDay, MAX_CONTENT_LEN);
    const kienThucMoi = cleanText(raw.kienThucMoi, MAX_CONTENT_LEN);
    const giaoBtvn = cleanText(raw.giaoBtvn, MAX_CONTENT_LEN);
    const keHoachBuoiSau = cleanText(raw.keHoachBuoiSau, MAX_CONTENT_LEN);

    const makeError = (
      maLoi: string,
      lop?: ScopedClass,
      student?: ScopedStudent,
    ): LarkBasePreviewRow => ({
      recordId: raw.recordId,
      phanLoai: 'loi',
      maLoi,
      lyDoBoQua: null,
      ngay,
      lopId: lop?.id ?? null,
      lopMa: lop?.ma ?? null,
      lopTen: lop?.ten ?? null,
      lopTenNguon: raw.lopTen ?? null,
      hocVienId: student?.id ?? null,
      hocVienMa: student?.ma ?? null,
      hocVienTen: student?.hoTen ?? null,
      hocVienTenNguon: raw.hocVienTen ?? null,
      buoiHocId: null,
      buoiMoi: false,
      trangThai,
      daLamBtvn: hw.value,
      daLamBtvnTrong: hw.empty,
      yThucDiem,
      nhanXet,
      keHoachDay,
      kienThucMoi,
      giaoBtvn,
      keHoachBuoiSau,
      soBuoiTruHienTai: 0,
      soBuoiTruMoi: 0,
      thayDoiSoBuoi: 0,
      khacBiet: [],
    });

    if (!ngay || !isCalendarDay(ngay)) {
      cacDong.push(makeError('INVALID_DATE'));
      continue;
    }

    const classMatch = matchClass(snapshot, raw);
    if (!classMatch.ok) {
      cacDong.push(makeError(classMatch.code));
      continue;
    }
    const lop = classMatch.lop;

    const studentMatch = matchStudent(snapshot, raw, lop.id);
    if (!studentMatch.ok) {
      cacDong.push(makeError(studentMatch.code, lop));
      continue;
    }
    const student = studentMatch.student;

    if (!trangThai) {
      cacDong.push(makeError('INVALID_STATUS', lop, student));
      continue;
    }

    const dupKey = `${lop.id}|${ngay}|${student.id}`;
    if (seenPairs.has(dupKey)) {
      cacDong.push(makeError('DUPLICATE_IN_FILE', lop, student));
      continue;
    }
    seenPairs.add(dupKey);

    const session = snapshot.sessionsByClassDay.get(pairKey(lop.id, ngay));
    const existingByPair = session
      ? snapshot.attendanceByPair.get(pairKey(session.id, student.id))
      : undefined;
    const existingByRec = snapshot.attendanceByExternalId.get(raw.recordId);

    // If this Lark recordId is already bound to a DIFFERENT session/student in DB, refuse to collide.
    if (
      existingByRec &&
      (!existingByPair || existingByRec.id !== existingByPair.id)
    ) {
      cacDong.push(makeError('LARK_ID_CONFLICT', lop, student));
      continue;
    }

    // Check `lockSessionRule` preconditions during preview so commit never fails on a blocked day/session.
    if (ngay > todayVn()) {
      cacDong.push(makeError('SESSION_IN_FUTURE', lop, student));
      continue;
    }
    if (
      session &&
      (session.trangThai === 'hoan' || session.trangThai === 'huy')
    ) {
      cacDong.push(makeError('SESSION_CALLED_OFF', lop, student));
      continue;
    }
    if (
      snapshot.holidays.some(
        (h) =>
          (h.coSoId === null || h.coSoId === lop.coSoId) &&
          ngay >= h.tuNgay &&
          ngay <= h.denNgay,
      )
    ) {
      cacDong.push(makeError('SESSION_ON_HOLIDAY', lop, student));
      continue;
    }
    if (snapshot.lockedMonths.has(ngay.slice(0, 7))) {
      cacDong.push(makeError('PAY_PERIOD_LOCKED', lop, student));
      continue;
    }

    const branch = snapshot.branchesById.get(lop.coSoId);
    const rule = sessionRuleFor(branch, session, ngay, env);

    if (existingByPair) {
      // Never overwrite attendance recorded manually by a coach in NocoEdu (`externalId === null`).
      if (!existingByPair.externalId) {
        cacDong.push({
          recordId: raw.recordId,
          phanLoai: 'bo_qua',
          maLoi: null,
          lyDoBoQua: 'MANUAL_ATTENDANCE_PROTECTED',
          ngay,
          lopId: lop.id,
          lopMa: lop.ma,
          lopTen: lop.ten,
          lopTenNguon: raw.lopTen ?? null,
          hocVienId: student.id,
          hocVienMa: student.ma,
          hocVienTen: student.hoTen,
          hocVienTenNguon: raw.hocVienTen ?? null,
          buoiHocId: session?.id ?? null,
          buoiMoi: false,
          trangThai,
          daLamBtvn: hw.value,
          daLamBtvnTrong: hw.empty,
          yThucDiem,
          nhanXet,
          keHoachDay,
          kienThucMoi,
          giaoBtvn,
          keHoachBuoiSau,
          soBuoiTruHienTai: existingByPair.soBuoiDaTru,
          soBuoiTruMoi: existingByPair.soBuoiDaTru,
          thayDoiSoBuoi: 0,
          khacBiet: [],
        });
        continue;
      }

      const suaGhiChuNham =
        ghiChu !== null &&
        existingByPair.nhanXet === ghiChu &&
        nhanXet !== ghiChu;
      const khacBiet = buildDiff(
        existingByPair,
        session,
        {
          trangThai,
          daLamBtvn: hw.value,
          daLamBtvnTrong: hw.empty,
          yThucDiem,
          nhanXet,
          keHoachDay,
          kienThucMoi,
          giaoBtvn,
          keHoachBuoiSau,
        },
        suaGhiChuNham,
      );

      if (khacBiet.length === 0) {
        cacDong.push({
          recordId: raw.recordId,
          phanLoai: 'bo_qua',
          maLoi: null,
          lyDoBoQua: 'UNCHANGED',
          ngay,
          lopId: lop.id,
          lopMa: lop.ma,
          lopTen: lop.ten,
          lopTenNguon: raw.lopTen ?? null,
          hocVienId: student.id,
          hocVienMa: student.ma,
          hocVienTen: student.hoTen,
          hocVienTenNguon: raw.hocVienTen ?? null,
          buoiHocId: session?.id ?? null,
          buoiMoi: false,
          trangThai,
          daLamBtvn: hw.value,
          daLamBtvnTrong: hw.empty,
          yThucDiem,
          nhanXet,
          keHoachDay,
          kienThucMoi,
          giaoBtvn,
          keHoachBuoiSau,
          soBuoiTruHienTai: existingByPair.soBuoiDaTru,
          soBuoiTruMoi: existingByPair.soBuoiDaTru,
          thayDoiSoBuoi: 0,
          khacBiet: [],
        });
        continue;
      }

      if (!input.capNhatDongLark) {
        cacDong.push({
          recordId: raw.recordId,
          phanLoai: 'bo_qua',
          maLoi: null,
          lyDoBoQua: 'EXISTING_LARK_SKIPPED',
          ngay,
          lopId: lop.id,
          lopMa: lop.ma,
          lopTen: lop.ten,
          lopTenNguon: raw.lopTen ?? null,
          hocVienId: student.id,
          hocVienMa: student.ma,
          hocVienTen: student.hoTen,
          hocVienTenNguon: raw.hocVienTen ?? null,
          buoiHocId: session?.id ?? null,
          buoiMoi: false,
          trangThai,
          daLamBtvn: hw.value,
          daLamBtvnTrong: hw.empty,
          yThucDiem,
          nhanXet,
          keHoachDay,
          kienThucMoi,
          giaoBtvn,
          keHoachBuoiSau,
          soBuoiTruHienTai: existingByPair.soBuoiDaTru,
          soBuoiTruMoi: existingByPair.soBuoiDaTru,
          thayDoiSoBuoi: 0,
          khacBiet,
        });
        continue;
      }

      // Update allowed: compute exact balance delta matching `saveAttendanceRow`.
      const targetDeduct =
        existingByPair.trangThai === trangThai || !existingByPair.tinhVaoSoDu
          ? existingByPair.soBuoiDaTru
          : sessionsToDeduct(
              trangThai,
              rule.excusedDeducts,
              rule.unexcusedDeducts,
            );

      cacDong.push({
        recordId: raw.recordId,
        phanLoai: 'cap_nhat',
        maLoi: null,
        lyDoBoQua: null,
        ngay,
        lopId: lop.id,
        lopMa: lop.ma,
        lopTen: lop.ten,
        lopTenNguon: raw.lopTen ?? null,
        hocVienId: student.id,
        hocVienMa: student.ma,
        hocVienTen: student.hoTen,
        hocVienTenNguon: raw.hocVienTen ?? null,
        buoiHocId: session?.id ?? null,
        buoiMoi: false,
        trangThai,
        daLamBtvn: hw.empty ? existingByPair.daLamBtvn : hw.value,
        daLamBtvnTrong: hw.empty,
        yThucDiem,
        nhanXet,
        keHoachDay,
        kienThucMoi,
        giaoBtvn,
        keHoachBuoiSau,
        soBuoiTruHienTai: existingByPair.soBuoiDaTru,
        soBuoiTruMoi: targetDeduct,
        thayDoiSoBuoi: existingByPair.soBuoiDaTru - targetDeduct,
        khacBiet,
        suaGhiChuNham,
      });
      continue;
    }

    // New attendance row!
    const buoiMoi = !session;
    if (buoiMoi) newSessionKeys.add(pairKey(lop.id, ngay));
    const targetDeduct = sessionsToDeduct(
      trangThai,
      rule.excusedDeducts,
      rule.unexcusedDeducts,
    );

    cacDong.push({
      recordId: raw.recordId,
      phanLoai: 'moi',
      maLoi: null,
      lyDoBoQua: null,
      ngay,
      lopId: lop.id,
      lopMa: lop.ma,
      lopTen: lop.ten,
      lopTenNguon: raw.lopTen ?? null,
      hocVienId: student.id,
      hocVienMa: student.ma,
      hocVienTen: student.hoTen,
      hocVienTenNguon: raw.hocVienTen ?? null,
      buoiHocId: session?.id ?? null,
      buoiMoi,
      trangThai,
      daLamBtvn: hw.value,
      daLamBtvnTrong: hw.empty,
      yThucDiem,
      nhanXet,
      keHoachDay,
      kienThucMoi,
      giaoBtvn,
      keHoachBuoiSau,
      soBuoiTruHienTai: 0,
      soBuoiTruMoi: targetDeduct,
      thayDoiSoBuoi: -targetDeduct,
      khacBiet: [],
    });
  }

  // Aggregate balance impact per student for actionable rows (`moi` and `cap_nhat`).
  const deltaByStudent = new Map<number, number>();
  let moi = 0;
  let capNhat = 0;
  let boQua = 0;
  let loi = 0;

  for (const row of cacDong) {
    if (row.phanLoai === 'moi') moi += 1;
    else if (row.phanLoai === 'cap_nhat') capNhat += 1;
    else if (row.phanLoai === 'bo_qua') boQua += 1;
    else loi += 1;

    if (
      (row.phanLoai === 'moi' || row.phanLoai === 'cap_nhat') &&
      row.hocVienId !== null &&
      row.thayDoiSoBuoi !== 0
    ) {
      deltaByStudent.set(
        row.hocVienId,
        (deltaByStudent.get(row.hocVienId) ?? 0) + row.thayDoiSoBuoi,
      );
    }
  }

  const tacDongSoDu: LarkBaseBalanceImpact[] = [];
  for (const [hocVienId, thayDoi] of deltaByStudent.entries()) {
    if (thayDoi === 0) continue;
    const student = snapshot.studentsById.get(hocVienId);
    if (!student) continue;
    const soBuoiSau = student.soBuoiConLai + thayDoi;
    const lop = student.lopId
      ? snapshot.classesById.get(student.lopId)
      : undefined;
    tacDongSoDu.push({
      hocVienId,
      ma: student.ma,
      hoTen: student.hoTen,
      lopTen: lop?.ten ?? null,
      soBuoiTruoc: student.soBuoiConLai,
      thayDoi,
      soBuoiSau,
      canhBao: balanceBand(soBuoiSau),
    });
  }
  tacDongSoDu.sort(
    (a, b) => a.soBuoiSau - b.soBuoiSau || a.ma.localeCompare(b.ma),
  );

  return {
    snapshot,
    result: {
      baseTen: input.baseTen,
      bangTen: input.bangTen,
      capNhatDongLark: input.capNhatDongLark,
      tongKet: {
        tongDong: cacDong.length,
        moi,
        capNhat,
        boQua,
        loi,
        buoiMoi: newSessionKeys.size,
        soHocVienDoiSoDu: tacDongSoDu.length,
      },
      cacDong,
      tacDongSoDu,
    },
  };
}

function scheduleTimesFor(
  snapshot: ScopedSnapshot,
  lopId: number,
  ngay: string,
): { gioBatDau: string; gioKetThuc: string } {
  const schedules = snapshot.schedulesByClass.get(lopId) ?? [];
  const thu = weekdayOf(ngay);
  const matching = schedules.find((s) => s.thu === thu) ?? schedules[0];
  if (matching) {
    return {
      gioBatDau: matching.gioBatDau,
      gioKetThuc: matching.gioKetThuc,
    };
  }
  return { gioBatDau: '00:00', gioKetThuc: '00:00' };
}

/**
 * Commit selected attendance rows atomically in one transaction.
 * Re-plans against the latest DB state inside the transaction so concurrent edits never corrupt balances.
 */
export async function commitLarkBaseAttendance(
  database: DatabaseManager,
  policies: LarkBasePolicies,
  input: {
    readonly baseTen: string;
    readonly bangTen: string;
    readonly capNhatDongLark: boolean;
    readonly dong: readonly LarkBaseAttendanceRow[];
    readonly selectedRecordIds: readonly string[];
  },
  userId: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<LarkBaseCommitResult> {
  const startedAt = new Date();
  const selectedSet = new Set(input.selectedRecordIds);

  return database.connection().transaction(async (tx) => {
    const { result, snapshot } = await previewLarkBaseAttendance(
      tx,
      policies,
      input,
      env,
    );

    const toApply = result.cacDong.filter(
      (row) =>
        selectedSet.has(row.recordId) &&
        (row.phanLoai === 'moi' || row.phanLoai === 'cap_nhat'),
    );

    const sessionIdByClassDay = new Map<string, number>();
    for (const [key, session] of snapshot.sessionsByClassDay.entries()) {
      sessionIdByClassDay.set(key, session.id);
    }
    const ruleBySessionId = new Map<
      number,
      { excusedDeducts: boolean; unexcusedDeducts: boolean }
    >();
    const contentToApply = new Map<
      number,
      Partial<Record<(typeof CONTENT_FIELDS)[number], string>>
    >();

    let buoiDaTao = 0;
    let diemDanhMoi = 0;
    let diemDanhCapNhat = 0;
    const touchedStudents = new Set<number>();
    let tuNgay: string | null = null;
    let denNgay: string | null = null;

    const buoiHocRepo = tx
      .repository('eduBuoiHoc')
      .withPolicy(policies.buoiHocManage);

    for (const row of toApply) {
      if (
        row.lopId === null ||
        row.hocVienId === null ||
        !row.ngay ||
        !row.trangThai
      ) {
        continue;
      }
      if (!tuNgay || row.ngay < tuNgay) tuNgay = row.ngay;
      if (!denNgay || row.ngay > denNgay) denNgay = row.ngay;

      const key = pairKey(row.lopId, row.ngay);
      let buoiHocId = sessionIdByClassDay.get(key);
      const lop = snapshot.classesById.get(row.lopId);

      if (buoiHocId === undefined) {
        const times = scheduleTimesFor(snapshot, row.lopId, row.ngay);
        const created = await buoiHocRepo.createOne({
          values: {
            lopId: row.lopId,
            ngay: row.ngay,
            gioBatDau: times.gioBatDau,
            gioKetThuc: times.gioKetThuc,
            hlvId: lop?.hlvId ?? null,
            loai: 'thuong',
            trangThai: 'da_diem_danh',
          },
        });
        buoiHocId = Number(created.record.id);
        sessionIdByClassDay.set(key, buoiHocId);
        buoiDaTao += 1;

        if (lop?.externalId) {
          const larkBuoiKey = `lark:buoi:${lop.externalId}:${row.ngay}`;
          const taken = await tx.query
            .selectFrom('eduBuoiHoc')
            .select('id')
            .where('externalId', '=', larkBuoiKey)
            .executeTakeFirst();
          if (!taken) {
            await tx.query
              .updateTable('eduBuoiHoc')
              .set({ externalId: larkBuoiKey })
              .where('id', '=', buoiHocId)
              .execute();
          }
        }
      }

      if (!lop) continue;

      let rule = ruleBySessionId.get(buoiHocId);
      if (!rule) {
        rule = await lockSessionRule(tx, buoiHocId, lop.coSoId);
        ruleBySessionId.set(buoiHocId, rule);
      }

      // Mark an existing planned session (`du_kien`) as taken (`da_diem_danh`) once attendance is imported into it.
      const existingSession = snapshot.sessionsByClassDay.get(key);
      if (existingSession && existingSession.trangThai === 'du_kien') {
        await tx.query
          .updateTable('eduBuoiHoc')
          .set({ trangThai: 'da_diem_danh' })
          .where('id', '=', buoiHocId)
          .where('trangThai', '=', 'du_kien')
          .execute();
      }

      const saved = await saveAttendanceRow(
        tx,
        policies.diemDanhRecord,
        {
          buoiHocId,
          hocVienId: row.hocVienId,
          trangThai: row.trangThai,
          daLamBtvn: row.daLamBtvn,
          nhanXet: row.nhanXet,
          keepNote: !row.suaGhiChuNham,
        },
        rule,
        userId,
      );

      // Persist non-permission Lark columns (`externalId`, `yThucDiem`).
      const extraSet: Record<string, unknown> = {};
      if (row.phanLoai === 'moi') {
        extraSet.externalId = row.recordId;
        diemDanhMoi += 1;
      } else {
        diemDanhCapNhat += 1;
      }
      if (row.yThucDiem !== null) {
        extraSet.yThucDiem = row.yThucDiem;
      }
      if (Object.keys(extraSet).length > 0) {
        await tx.query
          .updateTable('eduDiemDanh')
          .set(extraSet)
          .where('id', '=', saved.diemDanhId)
          .execute();
      }

      if (row.thayDoiSoBuoi !== 0) {
        touchedStudents.add(row.hocVienId);
      }

      // Accumulate non-empty session content fields (never clears existing content).
      const pending = contentToApply.get(buoiHocId) ?? {};
      for (const field of CONTENT_FIELDS) {
        const val = row[field];
        if (val !== null && !pending[field]) {
          pending[field] = val;
        }
      }
      if (Object.keys(pending).length > 0) {
        contentToApply.set(buoiHocId, pending);
      }
    }

    for (const [buoiHocId, fields] of contentToApply.entries()) {
      await tx.query
        .updateTable('eduBuoiHoc')
        .set(fields)
        .where('id', '=', buoiHocId)
        .execute();
    }

    const errorCounts: Record<string, number> = {};
    for (const row of result.cacDong) {
      if (row.maLoi) {
        errorCounts[row.maLoi] = (errorCounts[row.maLoi] ?? 0) + 1;
      }
    }

    // Write one audit log row (counts & error codes only — NEVER student names, phones or personal data).
    await tx.query
      .insertInto('eduNhapLarkNhatKy')
      .values({
        batDauLuc: startedAt,
        ketThucLuc: new Date(),
        nguoiChayId: userId,
        trangThai: 'thanh_cong',
        tongKet: {
          nguon: 'lark_base_diem_danh',
          bangTen: input.bangTen,
          capNhatDongLark: input.capNhatDongLark,
          tongDong: result.tongKet.tongDong,
          daChon: toApply.length,
          buoiDaTao,
          diemDanhMoi,
          diemDanhCapNhat,
          boQua:
            result.tongKet.boQua +
            (result.tongKet.moi + result.tongKet.capNhat - toApply.length),
          loi: result.tongKet.loi,
          hocVienDoiSoDu: touchedStudents.size,
          maLoi: errorCounts,
        },
      })
      .execute();

    return {
      buoiDaTao,
      diemDanhMoi,
      diemDanhCapNhat,
      boQua:
        result.tongKet.boQua +
        (result.tongKet.moi + result.tongKet.capNhat - toApply.length),
      loi: result.tongKet.loi,
      hocVienDoiSoDu: touchedStudents.size,
      tuNgay,
      denNgay,
    };
  });
}
