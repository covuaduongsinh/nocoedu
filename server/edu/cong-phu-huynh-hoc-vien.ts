import type { DatabaseManager } from '@nocobase/db';

import type {
  ParentChildPage,
  ParentLesson,
  ParentWeeklySlot,
} from '../../shared/edu-cong-phu-huynh.js';
import { currentTermNo, type Profile } from '../../shared/edu-phieu-bao.js';
import { withAbsenceNotices } from './bao-nghi-phu-huynh.js';
import type { FamilyChild } from './gia-dinh.js';
import { buildStudentFile, type StudentFileTable } from './ho-so.js';
import { asText } from './names.js';
import { COMMENT_PUBLISHED } from './nhan-xet.js';
import { chunksOf } from './read-all.js';
import { datesBetween, todayVn, weekdayOf } from './so-du.js';
import { addDays } from './thu-dot.js';

/**
 * The page of one child in the parent portal (D4-03b). The caller passes the child `requireChild` returned, so the
 * family was already checked.
 *
 * The numbers come from the same service as the staff's student file (`buildStudentFile`), never a second computation.
 * That answer holds money, a parent's phone number, staff names and the remarks of each session, so **every field of the
 * answer here is copied by name** (`ParentChildPage`); nothing of the file is spread or passed on.
 */

/**
 * What the file may open. The three tuition tables are needed to work out the terms; the parents and the books stay
 * closed, so no phone number is even read.
 */
const FILE_TABLES: readonly StudentFileTable[] = [
  'eduLop',
  'eduDiemDanh',
  'eduBuoiHoc',
  'eduGoiHoc',
  'eduThanhToan',
  'eduSoDuNhatKy',
];

export const PORTAL_RECENT_SESSIONS = 20;
/** How far ahead the timetable is shown, today included. */
export const PORTAL_UPCOMING_DAYS = 28;
const MAX_COMMENTS = 60;

type Query = ReturnType<DatabaseManager['connection']>['query'];

const isCalledOff = (status: string): status is 'hoan' | 'huy' =>
  status === 'hoan' || status === 'huy';

/** The latest sessions the child was marked in, newest first, without the ones called off. */
async function recentSessions(
  query: Query,
  rows: NonNullable<Profile['buoiHoc']>,
): Promise<ParentChildPage['buoiGanDay']> {
  const calledOff = new Set<number>();
  for (const part of chunksOf(
    rows.map((row) => row.buoiHocId),
    200,
  ))
    for (const session of await query
      .selectFrom('eduBuoiHoc')
      .select(['id', 'trangThai'])
      .where('id', 'in', part)
      .execute())
      if (isCalledOff(asText(session.trangThai)))
        calledOff.add(Number(session.id));
  return rows
    .filter((row) => !calledOff.has(row.buoiHocId))
    .slice(-PORTAL_RECENT_SESSIONS)
    .reverse()
    .map((row) => ({
      ngay: row.ngay,
      gioBatDau: row.gioBatDau,
      gioKetThuc: row.gioKetThuc,
      lop: row.lopTen,
      trangThai: row.trangThai,
    }));
}

async function publishedComments(
  query: Query,
  hocVienId: number,
): Promise<ParentChildPage['nhanXetThang']> {
  const rows = await query
    .selectFrom('eduNhanXetThang')
    .select(['id', 'thang', 'noiDung', 'phatHanhLuc'])
    .where('hocVienId', '=', hocVienId)
    // A draft never leaves the server (D4-02).
    .where('trangThai', '=', COMMENT_PUBLISHED)
    .execute();
  const publishedAt = (value: unknown): number =>
    value == null ? 0 : new Date(value as string).getTime();
  return rows
    .sort(
      (a, b) =>
        publishedAt(b.phatHanhLuc) - publishedAt(a.phatHanhLuc) ||
        Number(b.id) - Number(a.id),
    )
    .slice(0, MAX_COMMENTS)
    .map((row) => ({ ky: asText(row.thang), noiDung: asText(row.noiDung) }));
}

/**
 * The timetable of the class: its weekly slots and the coming lessons. A lesson that exists replaces the slot of the same
 * day and time; one already marked is not "coming" any more.
 */
async function timetable(
  query: Query,
  lopId: number,
  today: string,
): Promise<{
  lichTuan: ParentWeeklySlot[];
  lichSapToi: Omit<ParentLesson, 'baoNghi'>[];
}> {
  const lop = await query
    .selectFrom('eduLop')
    .select(['coSoId', 'trangThai'])
    .where('id', '=', lopId)
    .executeTakeFirst();
  if (!lop || lop.trangThai === 'da_dong')
    return { lichTuan: [], lichSapToi: [] };
  const lichTuan = (
    await query
      .selectFrom('eduLopLich')
      .select(['thu', 'gioBatDau', 'gioKetThuc'])
      .where('lopId', '=', lopId)
      .execute()
  )
    .map((row) => ({
      thu: Number(row.thu),
      gioBatDau: asText(row.gioBatDau),
      gioKetThuc: asText(row.gioKetThuc),
    }))
    .sort((a, b) => a.thu - b.thu || a.gioBatDau.localeCompare(b.gioBatDau));

  const until = addDays(today, PORTAL_UPCOMING_DAYS - 1);
  const sessions = await query
    .selectFrom('eduBuoiHoc')
    .select(['ngay', 'gioBatDau', 'gioKetThuc', 'trangThai', 'loai'])
    .where('lopId', '=', lopId)
    .where('ngay', '>=', today)
    .where('ngay', '<=', until)
    .execute();
  // Holidays of the whole centre and of the branch of the class. Their reason is a staff note and is not read.
  const holidays = (
    await query
      .selectFrom('eduNgayNghi')
      .select(['coSoId', 'tuNgay', 'denNgay'])
      .where('trangThai', '=', 'hieu_luc')
      .where('tuNgay', '<=', until)
      .where('denNgay', '>=', today)
      .execute()
  ).filter(
    (row) => row.coSoId == null || Number(row.coSoId) === Number(lop.coSoId),
  );
  const onHoliday = (day: string): boolean =>
    holidays.some(
      (row) => asText(row.tuNgay) <= day && day <= asText(row.denNgay),
    );

  const taken = new Set<string>();
  const lessons: Omit<ParentLesson, 'baoNghi'>[] = [];
  for (const session of sessions) {
    const ngay = asText(session.ngay);
    const gioBatDau = asText(session.gioBatDau);
    const status = asText(session.trangThai);
    taken.add(`${ngay} ${gioBatDau}`);
    if (status === 'da_diem_danh') continue;
    lessons.push({
      ngay,
      gioBatDau,
      gioKetThuc: asText(session.gioKetThuc),
      trangThai: isCalledOff(status)
        ? status
        : onHoliday(ngay)
          ? 'nghi_le'
          : 'du_kien',
      hocBu: session.loai === 'bu',
    });
  }
  for (const ngay of datesBetween(today, until)) {
    const thu = weekdayOf(ngay);
    for (const slot of lichTuan) {
      if (slot.thu !== thu || taken.has(`${ngay} ${slot.gioBatDau}`)) continue;
      lessons.push({
        ngay,
        gioBatDau: slot.gioBatDau,
        gioKetThuc: slot.gioKetThuc,
        trangThai: onHoliday(ngay) ? 'nghi_le' : 'du_kien',
        hocBu: false,
      });
    }
  }
  return {
    lichTuan,
    lichSapToi: lessons.sort(
      (a, b) =>
        a.ngay.localeCompare(b.ngay) || a.gioBatDau.localeCompare(b.gioBatDau),
    ),
  };
}

/** The page of the child; `null` when the student is gone. */
export async function readParentChildPage(
  database: DatabaseManager,
  child: FamilyChild,
  today: string = todayVn(),
  now: Date = new Date(),
): Promise<ParentChildPage | null> {
  const file = await buildStudentFile(
    database,
    { kind: 'checked', tables: FILE_TABLES },
    child.id,
  );
  if (!file) return null;
  const query = database.connection().query;
  const kySo = currentTermNo(file);
  const term = file.hocPhi?.cacKy.find((item) => item.kySo === kySo);
  // A child who paused or left has no lessons coming, whatever class the record still names.
  const attends = ['dang_hoc', 'hoc_thu'].includes(file.hocVien.trangThai);
  const { lichTuan, lichSapToi } =
    attends && file.hocVien.lopId !== null
      ? await timetable(query, file.hocVien.lopId, today)
      : { lichTuan: [], lichSapToi: [] };
  return {
    con: { id: child.id, ten: child.ten, lop: child.lop, lichTuan },
    soBuoi: {
      dangHoc: file.tongHop.soBuoiConLai,
      choCong: file.tongHop.soBuoiChoCong ?? 0,
      ky: term
        ? {
            kySo: term.kySo,
            soBuoi: term.soBuoi,
            daHoc: term.daDung,
            conLai: term.conLai,
          }
        : null,
    },
    buoiGanDay: await recentSessions(query, file.buoiHoc ?? []),
    nhanXetThang: await publishedComments(query, child.id),
    lichSapToi:
      file.hocVien.lopId === null
        ? []
        : await withAbsenceNotices(
            query,
            child.id,
            file.hocVien.lopId,
            lichSapToi,
            // A trial lesson has no register to excuse an absence from.
            file.hocVien.trangThai === 'dang_hoc',
            now,
          ),
  };
}
