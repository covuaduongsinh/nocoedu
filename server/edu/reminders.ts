import type {
  NotificationKindData,
  NotificationService,
  NotificationTemplateContent,
} from '@nocobase/app-plugin-notification/server';
import type { DatabaseManager } from '@nocobase/db';

import { LIEN_HE_OPEN_STATUSES } from '../../shared/edu-lien-he-status.js';
import { allForgotten } from './buoi-quen.js';
import {
  FREEZE_CALL_DAYS,
  FREEZE_ESCALATE_DAYS,
  freezeToldDay,
  readFreezeTalks,
} from './bao-luu-goi.js';
import { FREEZE_ACTIVE } from './bao-luu.js';
import { addDays, loadRule } from './luat-nhac.js';
import { asText } from './names.js';
import { isOpen } from './phan-anh.js';
import { birthdayNames, findBirthdays, type Birthday } from './sinh-nhat.js';
import { LOW_BALANCE_THRESHOLD, todayVn } from './so-du.js';

/*
 * Reminders carry counts only. A notification shows on a locked phone screen (web push), and the names are children
 * and parents, so no name or code is put in the title, the body or the data. The one exception is the birthday
 * reminder (D2-11): the call name and the class, never the full name or the birth year.
 */
export const ADMISSIONS_REMINDER_KIND = 'edu.admissions-due';
export const TUITION_REMINDER_KIND = 'edu.tuition-collection-due';
export const BIRTHDAY_REMINDER_KIND = 'edu.student-birthday';
export const COMPLAINT_REMINDER_KIND = 'edu.complaint-overdue';
export const FREEZE_UNTOLD_REMINDER_KIND = 'edu.freeze-untold';
export const FORGOTTEN_ATTENDANCE_KIND = 'edu.attendance-forgotten';
export const TASK_ASSIGNED_KIND = 'edu.task-assigned';
export const TASK_DONE_KIND = 'edu.task-done';

export interface BranchReminderGroup {
  readonly coSoId: number;
  readonly branchName: string;
  readonly count: number;
}

export interface DispatchSummary {
  readonly notificationsSent: number;
  readonly branchesNotified: number;
  readonly totalRecords: number;
}

export function renderAdmissionsReminderContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const branchName = asText(data.branchName);
  const count = asText(data.count ?? 0);
  const before = Number(data.moc ?? 0);
  if (before > 0) {
    if (locale.startsWith('zh')) {
      return {
        title: `[${branchName}] ${count} 条招生回访将在 ${before} 天后到期`,
        body: `${before} 天后有 ${count} 条招生线索需要跟进回访。`,
      };
    }
    if (locale.startsWith('en')) {
      return {
        title: `[${branchName}] ${count} admissions follow-ups due in ${before} day(s)`,
        body: `${count} admissions follow-up(s) are due in ${before} day(s).`,
      };
    }
    return {
      title: `[${branchName}] ${count} đơn tuyển sinh đến hạn sau ${before} ngày`,
      body: `Sau ${before} ngày có ${count} liên hệ tuyển sinh đến hạn chăm sóc lại.`,
    };
  }
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 条招生回访已到期`,
      body: `今日有 ${count} 条招生线索需要跟进回访。`,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} admissions follow-ups due`,
      body: `${count} admissions follow-up(s) are due today.`,
    };
  }
  return {
    title: `[${branchName}] ${count} đơn tuyển sinh đến hạn nhắc`,
    body: `Hôm nay có ${count} liên hệ tuyển sinh đến hạn chăm sóc lại.`,
  };
}

export function renderTuitionReminderContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const branchName = asText(data.branchName);
  const count = asText(data.count ?? 0);
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 名学员待催收学费`,
      body: `目前有 ${count} 名在读学员需要尽快收取下一期学费。`,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} student(s) due for tuition`,
      body: `${count} active student(s) have low or negative session balances and need collection.`,
    };
  }
  return {
    title: `[${branchName}] ${count} học viên cần thu học phí`,
    body: `Hiện có ${count} học viên đang học sắp hết buổi hoặc nợ buổi cần thu phí.`,
  };
}

export function renderComplaintReminderContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const branchName = asText(data.branchName);
  const count = asText(data.count ?? 0);
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 条投诉已逾期`,
      body: `有 ${count} 条投诉超过处理期限仍未解决。`,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} complaint(s) overdue`,
      body: `${count} complaint(s) are past their deadline and not resolved.`,
    };
  }
  return {
    title: `[${branchName}] ${count} phản ánh quá hạn xử lý`,
    body: `Có ${count} phản ánh đã quá hạn mà chưa giải quyết.`,
  };
}

export function renderFreezeUntoldReminderContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const branchName = asText(data.branchName);
  const count = asText(data.count ?? 0);
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 个停课保留即将到期，家长尚未通知`,
      body: `有 ${count} 个停课保留将在 ${FREEZE_ESCALATE_DAYS} 天内到期，还没有联系到家长。`,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} freeze(s) ending, family not told`,
      body: `${count} freeze(s) end within ${FREEZE_ESCALATE_DAYS} days and nobody has reached the family.`,
    };
  }
  return {
    title: `[${branchName}] ${count} bảo lưu sắp hết hạn, chưa báo phụ huynh`,
    body: `Còn không quá ${FREEZE_ESCALATE_DAYS} ngày mà chưa ai liên lạc được với phụ huynh của ${count} học viên.`,
  };
}

export function renderBirthdayReminderContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const branchName = asText(data.branchName);
  const count = asText(data.count ?? 0);
  const names = asText(data.names);
  const before = Number(data.moc ?? 0);
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 名学员${before > 0 ? `将在 ${before} 天后过生日` : '今天过生日'}`,
      body: names,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} student birthday(s) ${before > 0 ? `in ${before} day(s)` : 'today'}`,
      body: names,
    };
  }
  return {
    title: `[${branchName}] ${count} học viên sinh nhật ${before > 0 ? `sau ${before} ngày` : 'hôm nay'}`,
    body: names,
  };
}

async function branchNamesMap(
  database: DatabaseManager,
  coSoIds: readonly number[],
): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (coSoIds.length === 0) return out;
  const rows = await database
    .connection()
    .query.selectFrom('eduCoSo')
    .select(['id', 'ten'])
    .where('id', 'in', [...new Set(coSoIds)])
    .execute();
  for (const row of rows) {
    out.set(Number(row.id), asText(row.ten));
  }
  return out;
}

/**
 * The open contacts to call back, by branch. `moc` 0 is "due today or earlier" (what the reminder always was); a larger
 * `moc` is "due exactly that many days from today".
 */
export async function findDueAdmissionsByBranch(
  database: DatabaseManager,
  today: string = todayVn(),
  moc = 0,
): Promise<readonly BranchReminderGroup[]> {
  let query = database
    .connection()
    .query.selectFrom('eduLienHe')
    .select(['id', 'coSoId', 'ngayNhac', 'trangThai'])
    .where('trangThai', 'in', [...LIEN_HE_OPEN_STATUSES])
    .where('ngayNhac', 'is not', null);
  query =
    moc > 0
      ? query.where('ngayNhac', '=', addDays(today, moc))
      : query.where('ngayNhac', '<=', today);
  const rows = await query.orderBy('ngayNhac', 'asc').execute();

  const grouped = new Map<number, { count: number }>();
  for (const row of rows) {
    const due = asText(row.ngayNhac).trim();
    if (!due) continue;
    const coSoId = Number(row.coSoId);
    const entry = grouped.get(coSoId) ?? { count: 0 };
    entry.count += 1;
    grouped.set(coSoId, entry);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, entry]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count: entry.count,
  }));
}

export interface BirthdayGroup extends BranchReminderGroup {
  readonly birthdays: readonly Birthday[];
}

/** The students whose birthday is exactly `moc` days from today, by branch. */
export async function findBirthdaysByBranch(
  database: DatabaseManager,
  today: string = todayVn(),
  moc = 0,
): Promise<readonly BirthdayGroup[]> {
  const grouped = new Map<number, Birthday[]>();
  for (const item of await findBirthdays(database, addDays(today, moc), 1)) {
    grouped.set(item.coSoId, [...(grouped.get(item.coSoId) ?? []), item]);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, birthdays]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count: birthdays.length,
    birthdays,
  }));
}

export async function findTuitionDueByBranch(
  database: DatabaseManager,
): Promise<readonly BranchReminderGroup[]> {
  const rows = await database
    .connection()
    .query.selectFrom('eduHocVien')
    .select(['id', 'coSoId', 'soBuoiConLai'])
    .where('trangThai', '=', 'dang_hoc')
    .where('soBuoiConLai', '<=', LOW_BALANCE_THRESHOLD)
    .orderBy('soBuoiConLai', 'asc')
    .execute();

  const grouped = new Map<number, { count: number }>();
  for (const row of rows) {
    const coSoId = Number(row.coSoId);
    const entry = grouped.get(coSoId) ?? { count: 0 };
    entry.count += 1;
    grouped.set(coSoId, entry);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, entry]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count: entry.count,
  }));
}

/** The complaints still open past their deadline, by branch (D2-07). Counts only: never a word of a complaint. */
export async function findOverdueComplaintsByBranch(
  database: DatabaseManager,
  now: Date = new Date(),
): Promise<readonly BranchReminderGroup[]> {
  const rows = await database
    .connection()
    .query.selectFrom('eduPhanAnh')
    .select(['coSoId', 'trangThai', 'hanXuLy'])
    .execute();
  const grouped = new Map<number, number>();
  for (const row of rows) {
    if (!isOpen(asText(row.trangThai))) continue;
    if (new Date(row.hanXuLy as string).getTime() >= now.getTime()) continue;
    const coSoId = Number(row.coSoId);
    grouped.set(coSoId, (grouped.get(coSoId) ?? 0) + 1);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, count]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count,
  }));
}

/** The running freezes ending within the last days whose family nobody has reached, by branch. */
export async function findUntoldFreezesByBranch(
  database: DatabaseManager,
  today: string = todayVn(),
): Promise<readonly BranchReminderGroup[]> {
  const rows = await database
    .connection()
    .query.selectFrom('eduBaoLuu')
    .select(['hocVienId', 'coSoId', 'hanCuoi'])
    .where('trangThai', '=', FREEZE_ACTIVE)
    .where('hanCuoi', '>=', today)
    .where('hanCuoi', '<=', addDays(today, FREEZE_ESCALATE_DAYS))
    .execute();
  if (rows.length === 0) return [];
  const talks = await readFreezeTalks(
    database.connection(),
    rows.map((row) => Number(row.hocVienId)),
    addDays(today, -FREEZE_CALL_DAYS),
  );
  const grouped = new Map<number, number>();
  for (const row of rows) {
    const told = freezeToldDay(
      asText(row.hanCuoi),
      talks.get(Number(row.hocVienId)) ?? [],
    );
    if (told) continue;
    const coSoId = Number(row.coSoId);
    grouped.set(coSoId, (grouped.get(coSoId) ?? 0) + 1);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, count]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count,
  }));
}

/** The people who hold one of the sets, whose account is not disabled. */
export async function holdersOf(
  database: DatabaseManager,
  permissionSets: readonly string[],
): Promise<readonly string[]> {
  const q = database.connection().query;
  const holders = await q
    .selectFrom('authorizationPermissionSetAssignments')
    .select('subjectId')
    .where('subjectType', '=', 'user')
    .where('permissionSetKey', 'in', [...permissionSets])
    .execute();
  const ids = [...new Set(holders.map((row) => asText(row.subjectId)))].filter(
    Boolean,
  );
  if (ids.length === 0) return [];
  const active = await q
    .selectFrom('user')
    .select('id')
    .where('id', 'in', ids)
    .where('disabledAt', 'is', null)
    .execute();
  return active.map((row) => asText(row.id));
}

export async function recipientsForBranch(
  database: DatabaseManager,
  coSoId: number,
  permissionSets: readonly string[],
): Promise<readonly string[]> {
  const q = database.connection().query;
  const [branchManagers, roleHolders] = await Promise.all([
    q
      .selectFrom('eduCoSoQuanLy')
      .select('userId')
      .where('coSoId', '=', coSoId)
      .execute(),
    permissionSets.length > 0
      ? q
          .selectFrom('authorizationPermissionSetAssignments')
          .select('subjectId')
          .where('subjectType', '=', 'user')
          .where('permissionSetKey', 'in', [...permissionSets])
          .execute()
      : Promise.resolve([]),
  ]);

  const candidates = [
    ...new Set([
      ...branchManagers.map((row) => asText(row.userId)),
      ...roleHolders.map((row) => asText(row.subjectId)),
    ]),
  ].filter(Boolean);

  if (candidates.length === 0) return [];

  const activeUsers = await q
    .selectFrom('user')
    .select('id')
    .where('id', 'in', candidates)
    .where('disabledAt', 'is', null)
    .execute();

  return activeUsers.map((row) => asText(row.id));
}

export async function dispatchAdmissionsReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly today?: string; readonly occurrenceId?: string } = {},
): Promise<DispatchSummary> {
  const today = options.today ?? todayVn();
  // The rules of the administrator (D2-08): off, which days, who is told. With no row this is the old reminder.
  const rule = await loadRule(database, 'tuyen_sinh');
  let notificationsSent = 0;
  let branchesNotified = 0;
  let totalRecords = 0;
  if (!rule.batDat)
    return { notificationsSent, branchesNotified, totalRecords };

  for (const moc of rule.moc) {
    const groups = await findDueAdmissionsByBranch(database, today, moc);
    // Day 0 keeps the key the reminder always had; the days before the due day add theirs so they never collide.
    const suffix = moc > 0 ? `:moc${moc}` : '';
    for (const group of groups) {
      totalRecords += group.count;
      const recipients = await recipientsForBranch(database, group.coSoId, [
        ...rule.nguoiNhan,
        'root',
      ]);
      if (recipients.length === 0) continue;

      await notifications.notify(ADMISSIONS_REMINDER_KIND, {
        to: recipients,
        data: {
          branchName: group.branchName,
          count: group.count,
          today,
          moc,
        },
        target: { type: 'route', path: '/tuyen-sinh' },
        source: { type: 'eduCoSo', referenceId: String(group.coSoId) },
        idempotencyKey: options.occurrenceId
          ? `${ADMISSIONS_REMINDER_KIND}:${group.coSoId}:${options.occurrenceId}${suffix}`
          : `${ADMISSIONS_REMINDER_KIND}:${today}:coSo:${group.coSoId}${suffix}`,
      });
      notificationsSent += 1;
      branchesNotified += 1;
    }
  }

  return { notificationsSent, branchesNotified, totalRecords };
}

export async function dispatchTuitionReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly today?: string; readonly occurrenceId?: string } = {},
): Promise<DispatchSummary> {
  const today = options.today ?? todayVn();
  const rule = await loadRule(database, 'hoc_phi');
  let notificationsSent = 0;
  let branchesNotified = 0;
  let totalRecords = 0;
  if (!rule.batDat)
    return { notificationsSent, branchesNotified, totalRecords };
  const groups = await findTuitionDueByBranch(database);

  for (const group of groups) {
    totalRecords += group.count;
    const recipients = await recipientsForBranch(database, group.coSoId, [
      ...rule.nguoiNhan,
      'root',
    ]);
    if (recipients.length === 0) continue;

    await notifications.notify(TUITION_REMINDER_KIND, {
      to: recipients,
      data: {
        branchName: group.branchName,
        count: group.count,
        today,
      },
      target: { type: 'route', path: '/hoc-phi?tab=can-thu' },
      source: { type: 'eduCoSo', referenceId: String(group.coSoId) },
      idempotencyKey: options.occurrenceId
        ? `${TUITION_REMINDER_KIND}:${group.coSoId}:${options.occurrenceId}`
        : `${TUITION_REMINDER_KIND}:${today}:coSo:${group.coSoId}`,
    });
    notificationsSent += 1;
    branchesNotified += 1;
  }

  return { notificationsSent, branchesNotified, totalRecords };
}

/** Tells the administrators, once a day, about freezes close to their deadline whose family nobody has reached. */
export async function dispatchFreezeUntoldReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly today?: string } = {},
): Promise<DispatchSummary> {
  const today = options.today ?? todayVn();
  let notificationsSent = 0;
  let totalRecords = 0;
  const groups = await findUntoldFreezesByBranch(database, today);
  const recipients = groups.length
    ? await holdersOf(database, ['edu_quan_tri', 'root'])
    : [];

  for (const group of groups) {
    totalRecords += group.count;
    if (recipients.length === 0) continue;
    await notifications.notify(FREEZE_UNTOLD_REMINDER_KIND, {
      to: recipients,
      data: { branchName: group.branchName, count: group.count, today },
      target: { type: 'route', path: '/cham-soc' },
      source: { type: 'eduCoSo', referenceId: String(group.coSoId) },
      idempotencyKey: `${FREEZE_UNTOLD_REMINDER_KIND}:${today}:coSo:${group.coSoId}`,
    });
    notificationsSent += 1;
  }

  return {
    notificationsSent,
    branchesNotified: notificationsSent,
    totalRecords,
  };
}

export function renderForgottenAttendanceContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const count = asText(data.count ?? 0);
  if (locale.startsWith('zh'))
    return {
      title: `您有 ${count} 节课尚未点名`,
      body: '打开“我的今天”完成点名。',
    };
  if (locale.startsWith('en'))
    return {
      title: `${count} session(s) of yours are not marked`,
      body: 'Open "My day" to take attendance.',
    };
  return {
    title: `Bạn còn ${count} buổi chưa điểm danh`,
    body: 'Mở "Hôm nay của tôi" để điểm danh.',
  };
}

/** The forgotten sessions by branch: the preview of the evening message. Counts only. */
export async function findForgottenByBranch(
  database: DatabaseManager,
): Promise<readonly BranchReminderGroup[]> {
  const grouped = new Map<number, number>();
  for (const session of await allForgotten(database.connection().query))
    grouped.set(session.coSoId, (grouped.get(session.coSoId) ?? 0) + 1);
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped].map(([coSoId, count]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count,
  }));
}

/** The 21:00 message (V-08): one to each coach with sessions nobody took, saying how many. Off until turned on. */
export async function dispatchForgottenAttendanceReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly now?: Date } = {},
): Promise<DispatchSummary> {
  const now = options.now ?? new Date();
  const rule = await loadRule(database, 'diem_danh_quen');
  const perCoach = new Map<string, number>();
  const sessions = rule.batDat
    ? await allForgotten(database.connection().query, now)
    : [];
  for (const session of sessions)
    for (const userId of session.userIds)
      perCoach.set(userId, (perCoach.get(userId) ?? 0) + 1);
  const today = todayVn(now);
  for (const [userId, count] of perCoach)
    await notifications.notify(FORGOTTEN_ATTENDANCE_KIND, {
      to: [userId],
      data: { count },
      target: { type: 'route', path: '/hom-nay' },
      source: { type: 'eduBuoiHoc', referenceId: today },
      idempotencyKey: `${FORGOTTEN_ATTENDANCE_KIND}:${today}:${userId}`,
    });
  return {
    notificationsSent: perCoach.size,
    branchesNotified: new Set(sessions.map((session) => session.coSoId)).size,
    totalRecords: sessions.length,
  };
}

export async function dispatchBirthdayReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly today?: string } = {},
): Promise<DispatchSummary> {
  const today = options.today ?? todayVn();
  const rule = await loadRule(database, 'sinh_nhat');
  let notificationsSent = 0;
  let branchesNotified = 0;
  let totalRecords = 0;
  if (!rule.batDat)
    return { notificationsSent, branchesNotified, totalRecords };

  for (const moc of rule.moc) {
    for (const group of await findBirthdaysByBranch(database, today, moc)) {
      totalRecords += group.count;
      const recipients = await recipientsForBranch(database, group.coSoId, [
        ...rule.nguoiNhan,
        'root',
      ]);
      if (recipients.length === 0) continue;

      await notifications.notify(BIRTHDAY_REMINDER_KIND, {
        to: recipients,
        data: {
          branchName: group.branchName,
          count: group.count,
          names: birthdayNames(group.birthdays),
          moc,
        },
        target: { type: 'route', path: '/' },
        source: { type: 'eduCoSo', referenceId: String(group.coSoId) },
        // One per branch, day and milestone, however often the schedule runs that day.
        idempotencyKey: `${BIRTHDAY_REMINDER_KIND}:${today}:coSo:${group.coSoId}:moc${moc}`,
      });
      notificationsSent += 1;
      branchesNotified += 1;
    }
  }

  return { notificationsSent, branchesNotified, totalRecords };
}

export async function dispatchComplaintReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly now?: Date } = {},
): Promise<DispatchSummary> {
  const now = options.now ?? new Date();
  const today = todayVn(now);
  const rule = await loadRule(database, 'phan_anh');
  let notificationsSent = 0;
  let branchesNotified = 0;
  let totalRecords = 0;
  if (!rule.batDat)
    return { notificationsSent, branchesNotified, totalRecords };

  for (const group of await findOverdueComplaintsByBranch(database, now)) {
    totalRecords += group.count;
    const recipients = await recipientsForBranch(database, group.coSoId, [
      ...rule.nguoiNhan,
      'root',
    ]);
    if (recipients.length === 0) continue;

    await notifications.notify(COMPLAINT_REMINDER_KIND, {
      to: recipients,
      data: { branchName: group.branchName, count: group.count, today },
      target: { type: 'route', path: '/phan-anh' },
      source: { type: 'eduCoSo', referenceId: String(group.coSoId) },
      // One per branch and day, however often the schedule runs that day.
      idempotencyKey: `${COMPLAINT_REMINDER_KIND}:${today}:coSo:${group.coSoId}`,
    });
    notificationsSent += 1;
    branchesNotified += 1;
  }

  return { notificationsSent, branchesNotified, totalRecords };
}

/**
 * "A task was given to you" (E-01). The text of a task is free text that may name a child or a family, so it is never
 * in the notification: only the deadline, when there is one.
 */
export function renderTaskAssignedContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const deadline = asText(data.hanXuLy ?? '');
  const day = deadline
    ? `${deadline.slice(8, 10)}/${deadline.slice(5, 7)}/${deadline.slice(0, 4)}`
    : '';
  if (locale.startsWith('zh'))
    return {
      title: '您被分配了一项新任务',
      body: day
        ? `截止日期 ${day}。打开“待办事项”查看。`
        : '打开“待办事项”查看。',
    };
  if (locale.startsWith('en'))
    return {
      title: 'A task was given to you',
      body: day
        ? `Due ${day}. Open "To-do" to see it.`
        : 'Open "To-do" to see it.',
    };
  return {
    title: 'Bạn được giao một việc mới',
    body: day
      ? `Hạn ${day}. Mở "Việc cần xử lý" để xem.`
      : 'Mở "Việc cần xử lý" để xem.',
  };
}

export function renderTaskDoneContent({
  locale,
}: {
  readonly locale: string;
}): { title: string; body: string } {
  if (locale.startsWith('zh'))
    return { title: '您分配的任务已完成', body: '打开“待办事项”查看。' };
  if (locale.startsWith('en'))
    return {
      title: 'A task you gave is done',
      body: 'Open "To-do" to see it.',
    };
  return {
    title: 'Một việc bạn giao đã xong',
    body: 'Mở "Việc cần xử lý" để xem.',
  };
}

/** Tells who gave a task that it is done. Never the text of the task or its result. */
export async function notifyTaskDone(
  notifications: NotificationService,
  task: { readonly id: number; readonly to: string; readonly xongLuc: Date },
): Promise<void> {
  await notifications.notify(TASK_DONE_KIND, {
    to: [task.to],
    data: {},
    target: { type: 'route', path: '/viec' },
    source: { type: 'eduViec', referenceId: String(task.id) },
    // A reopened task that is finished again is told again.
    idempotencyKey: `${TASK_DONE_KIND}:${task.id}:${task.xongLuc.getTime()}`,
  });
}

/** Tells the person a task was given to, in the application. Never the text of the task. */
export async function notifyTaskAssigned(
  notifications: NotificationService,
  task: {
    readonly id: number;
    readonly to: string;
    readonly hanXuLy: string | null;
  },
): Promise<void> {
  await notifications.notify(TASK_ASSIGNED_KIND, {
    to: [task.to],
    data: { hanXuLy: task.hanXuLy ?? '' },
    target: { type: 'route', path: '/viec' },
    source: { type: 'eduViec', referenceId: String(task.id) },
    idempotencyKey: `${TASK_ASSIGNED_KIND}:${task.id}`,
  });
}
