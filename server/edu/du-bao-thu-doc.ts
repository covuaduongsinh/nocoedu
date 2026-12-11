import type { DatabaseManager } from '@nocobase/db';

import { covers, extraLessons, type ExtraLesson } from './ca-them.js';
import {
  MAX_HORIZON_DAYS,
  nextTermAmount,
  runOutDay,
  upcomingSessionDays,
  type ExistingSession,
  type HolidayRange,
  type RunOut,
  type Slot,
} from './du-bao-thu.js';
import { asText } from './names.js';
import { latestPackageId } from './phieu-bao.js';
import { chunksOf } from './read-all.js';
import { asBoolean } from './so-du.js';
import { ACTIVE_PAYMENT } from './thanh-toan.js';
import { INSTALMENT_WAITING, addDays } from './thu-dot.js';

type Query = ReturnType<DatabaseManager['connection']>['query'];

export interface StudentForForecast {
  readonly id: number;
  readonly lopId: number | null;
  readonly coSoId: number | null;
  readonly soBuoiConLai: number;
}

export interface StudentForecast {
  readonly hocVienId: number;
  readonly choCong: number;
  readonly conLai: number;
  readonly hetBuoi: RunOut;
  /** The money of the next term: `null` when unknown or when the caller was not asked for money. */
  readonly soTien: number | null;
}

export interface Forecast {
  readonly nhanDinh: ReadonlyMap<number, StudentForecast>;
  /** At least one holiday that has not ended is entered; false is the "holidays are not counted yet" note. */
  readonly coLichNghi: boolean;
}

const IN_CHUNK = 200;

interface OwnPackage {
  readonly id: number;
  readonly hocVienId: number;
  readonly ngayMua: string;
  readonly trangThai: string;
  readonly thanhTien: number;
  readonly tienSach: number;
  readonly chiaDot: boolean;
}

/**
 * The run-out forecast of the given students. `students` must already be filtered by the caller's policy: this reads by
 * their ids and adds nothing the policy did not allow. `withMoney` is only for a caller who sees tuition (packages and
 * payments): without it no payment is read and every `soTien` is `null`.
 */
export async function readForecast(
  query: Query,
  students: readonly StudentForForecast[],
  today: string,
  options: { readonly withMoney: boolean },
): Promise<Forecast> {
  const until = addDays(today, MAX_HORIZON_DAYS);
  const studentIds = students.map((s) => s.id);
  const extrasOf = new Map<number, ExtraLesson[]>();
  for (const part of chunksOf(studentIds, IN_CHUNK)) {
    for (const extra of await extraLessons(
      query,
      { hocVienIds: part },
      today,
    )) {
      const list = extrasOf.get(extra.hocVienId) ?? [];
      list.push(extra);
      extrasOf.set(extra.hocVienId, list);
    }
  }
  const classIds = [
    ...new Set([
      ...students.map((s) => s.lopId).filter((id): id is number => id !== null),
      ...[...extrasOf.values()].flat().map((extra) => extra.lopId),
    ]),
  ];

  const slotsOf = new Map<number, Slot[]>();
  const sessionsOf = new Map<number, ExistingSession[]>();
  for (const part of chunksOf(classIds, IN_CHUNK)) {
    for (const row of await query
      .selectFrom('eduLopLich')
      .select(['lopId', 'thu', 'gioBatDau'])
      .where('lopId', 'in', part)
      .execute()) {
      const list = slotsOf.get(Number(row.lopId)) ?? [];
      list.push({ thu: Number(row.thu), gioBatDau: asText(row.gioBatDau) });
      slotsOf.set(Number(row.lopId), list);
    }
    for (const row of await query
      .selectFrom('eduBuoiHoc')
      .select(['lopId', 'ngay', 'gioBatDau', 'trangThai'])
      .where('lopId', 'in', part)
      .where('ngay', '>=', today)
      .where('ngay', '<=', until)
      .execute()) {
      const list = sessionsOf.get(Number(row.lopId)) ?? [];
      list.push({
        ngay: asText(row.ngay),
        gioBatDau: asText(row.gioBatDau),
        trangThai: asText(row.trangThai),
      });
      sessionsOf.set(Number(row.lopId), list);
    }
  }

  const holidayRows = await query
    .selectFrom('eduNgayNghi')
    .select(['coSoId', 'tuNgay', 'denNgay'])
    .where('trangThai', '=', 'hieu_luc')
    .where('denNgay', '>=', today)
    .execute();
  const holidaysOf = (coSoId: number | null): HolidayRange[] =>
    holidayRows
      .filter(
        (row) =>
          row.coSoId === null ||
          row.coSoId === undefined ||
          (coSoId !== null && Number(row.coSoId) === coSoId),
      )
      .map((row) => ({
        tuNgay: asText(row.tuNgay),
        denNgay: asText(row.denNgay),
      }));

  // Packages: the waiting instalments always count; the money only for a caller who sees tuition.
  const packages = new Map<number, OwnPackage[]>();
  for (const part of chunksOf(studentIds, IN_CHUNK)) {
    for (const row of await query
      .selectFrom('eduGoiHoc')
      .select([
        'id',
        'hocVienId',
        'ngayMua',
        'trangThai',
        'thanhTien',
        'tienSach',
        'chiaDot',
      ])
      .where('hocVienId', 'in', part)
      .execute()) {
      const list = packages.get(Number(row.hocVienId)) ?? [];
      list.push({
        id: Number(row.id),
        hocVienId: Number(row.hocVienId),
        ngayMua: asText(row.ngayMua),
        trangThai: asText(row.trangThai),
        thanhTien: Number(row.thanhTien ?? 0),
        tienSach: Number(row.tienSach ?? 0),
        chiaDot: asBoolean(row.chiaDot),
      });
      packages.set(Number(row.hocVienId), list);
    }
  }
  const studentOfPackage = new Map<number, number>();
  for (const list of packages.values())
    for (const pack of list) studentOfPackage.set(pack.id, pack.hocVienId);
  const waitingOf = new Map<number, number>();
  const paidOf = new Map<number, number>();
  for (const part of chunksOf([...studentOfPackage.keys()], IN_CHUNK)) {
    for (const row of await query
      .selectFrom('eduDotThu')
      .select(['goiHocId', 'soBuoi'])
      .where('goiHocId', 'in', part)
      .where('trangThai', '=', INSTALMENT_WAITING)
      .execute()) {
      const student = studentOfPackage.get(Number(row.goiHocId));
      if (student !== undefined)
        waitingOf.set(
          student,
          (waitingOf.get(student) ?? 0) + Number(row.soBuoi ?? 0),
        );
    }
    if (!options.withMoney) continue;
    for (const row of await query
      .selectFrom('eduThanhToan')
      .select(['goiHocId', 'soTien'])
      .where('goiHocId', 'in', part)
      .where('trangThai', '=', ACTIVE_PAYMENT)
      .execute()) {
      const id = Number(row.goiHocId);
      paidOf.set(id, (paidOf.get(id) ?? 0) + Number(row.soTien ?? 0));
    }
  }

  const daysOfClass = new Map<string, string[]>();
  const nhanDinh = new Map<number, StudentForecast>();
  for (const student of students) {
    const choCong = waitingOf.get(student.id) ?? 0;
    const conLai = student.soBuoiConLai + choCong;
    let days: string[] = [];
    if (student.lopId !== null) {
      // Holidays differ by branch, so the days are cached per class and branch.
      const cacheKey = `${student.lopId}|${student.coSoId ?? ''}`;
      const cached = daysOfClass.get(cacheKey);
      days =
        cached ??
        upcomingSessionDays(
          slotsOf.get(student.lopId) ?? [],
          sessionsOf.get(student.lopId) ?? [],
          holidaysOf(student.coSoId),
          today,
          until,
        );
      daysOfClass.set(cacheKey, days);
    }
    // The other lessons of their week (V-06). One of the class they are in now is counted above already.
    const extras = (extrasOf.get(student.id) ?? []).filter(
      (extra) => extra.lopId !== student.lopId,
    );
    if (extras.length > 0)
      days = [
        ...days,
        ...extras.flatMap((extra) =>
          upcomingSessionDays(
            [extra],
            (sessionsOf.get(extra.lopId) ?? []).filter((session) =>
              covers(extra, session.ngay, session.gioBatDau),
            ),
            holidaysOf(student.coSoId),
            today,
            until,
          ).filter(
            (day) =>
              extra.tuNgay <= day &&
              (extra.denNgay === null || day <= extra.denNgay),
          ),
        ),
      ].sort();
    let soTien: number | null = null;
    if (options.withMoney) {
      const own = packages.get(student.id) ?? [];
      const latestId = latestPackageId(own);
      const latest = own.find((pack) => pack.id === latestId) ?? null;
      const priced = own.filter((pack) => pack.thanhTien > 0);
      const pricedId = latestPackageId(priced);
      soTien = nextTermAmount(
        latest ? { ...latest, daThu: paidOf.get(latest.id) ?? 0 } : null,
        priced.find((pack) => pack.id === pricedId) ?? null,
      );
    }
    nhanDinh.set(student.id, {
      hocVienId: student.id,
      choCong,
      conLai,
      hetBuoi: runOutDay(conLai, days),
      soTien,
    });
  }
  return { nhanDinh, coLichNghi: holidayRows.length > 0 };
}

/** A student of the "Cần thu" list, with the fields the forecast needs (the list itself carries no branch). */
interface NeedRow {
  readonly id: number;
  readonly lopId: number | null;
  readonly soBuoiConLai: number;
}

/**
 * The rows of the "Cần thu" list with the day each student runs out of sessions (`ngayHetBuoi`, `null` when it is not
 * known) and why it is not known (`trangThaiDuBao`). Only the day is added, never money, so a coach may receive it. The
 * branch of each student is read here because the list does not carry it and holidays differ by branch.
 */
export async function withRunOutDay<T extends NeedRow>(
  query: Query,
  rows: readonly T[],
  today: string,
): Promise<{
  rows: (T & {
    ngayHetBuoi: string | null;
    trangThaiDuBao: RunOut['trangThai'];
  })[];
  coLichNghi: boolean;
}> {
  const branchOf = new Map<number, number | null>();
  for (const part of chunksOf(
    rows.map((row) => row.id),
    IN_CHUNK,
  )) {
    for (const row of await query
      .selectFrom('eduHocVien')
      .select(['id', 'coSoId'])
      .where('id', 'in', part)
      .execute())
      branchOf.set(
        Number(row.id),
        row.coSoId == null ? null : Number(row.coSoId),
      );
  }
  const forecast = await readForecast(
    query,
    rows.map((row) => ({
      id: row.id,
      lopId: row.lopId,
      coSoId: branchOf.get(row.id) ?? null,
      soBuoiConLai: row.soBuoiConLai,
    })),
    today,
    { withMoney: false },
  );
  return {
    rows: rows.map((row) => {
      const found = forecast.nhanDinh.get(row.id);
      return {
        ...row,
        ngayHetBuoi: found?.hetBuoi.ngay ?? null,
        trangThaiDuBao: found?.hetBuoi.trangThai ?? 'khong_lich',
      };
    }),
    coLichNghi: forecast.coLichNghi,
  };
}
