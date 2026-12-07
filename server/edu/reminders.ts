import type {
  NotificationKindData,
  NotificationService,
  NotificationTemplateContent,
} from '@nocobase/app-plugin-notification/server';
import type { DatabaseManager } from '@nocobase/db';

import { asText } from './names.js';
import { LOW_BALANCE_THRESHOLD, todayVn } from './so-du.js';

export const ADMISSIONS_REMINDER_KIND = 'edu.admissions-due';
export const TUITION_REMINDER_KIND = 'edu.tuition-collection-due';

export interface BranchReminderGroup {
  readonly coSoId: number;
  readonly branchName: string;
  readonly count: number;
  readonly sampleNames: readonly string[];
}

export interface DispatchSummary {
  readonly notificationsSent: number;
  readonly branchesNotified: number;
  readonly totalRecords: number;
}

const MAX_SAMPLE_NAMES = 3;

function formatSampleNames(names: readonly string[]): string {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length === 0) return '';
  if (unique.length <= MAX_SAMPLE_NAMES) return unique.join(', ');
  const head = unique.slice(0, MAX_SAMPLE_NAMES).join(', ');
  return `${head} (+${unique.length - MAX_SAMPLE_NAMES})`;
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
  const names = asText(data.names);
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 条招生回访已到期`,
      body: names
        ? `今日需联系 ${count} 位家长：${names}。`
        : `今日有 ${count} 条招生线索需要跟进回访。`,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} admissions follow-ups due`,
      body: names
        ? `${count} parent contact(s) due today: ${names}.`
        : `${count} admissions follow-up(s) are due today.`,
    };
  }
  return {
    title: `[${branchName}] ${count} đơn tuyển sinh đến hạn nhắc`,
    body: names
      ? `Hôm nay có ${count} liên hệ cần chăm sóc lại: ${names}.`
      : `Hôm nay có ${count} liên hệ tuyển sinh đến hạn chăm sóc lại.`,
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
  const names = asText(data.names);
  if (locale.startsWith('zh')) {
    return {
      title: `[${branchName}] ${count} 名学员待催收学费`,
      body: names
        ? `以下学员剩余课时不足或已超课时：${names}。`
        : `目前有 ${count} 名在读学员需要尽快收取下一期学费。`,
    };
  }
  if (locale.startsWith('en')) {
    return {
      title: `[${branchName}] ${count} student(s) due for tuition`,
      body: names
        ? `Low or negative session balance: ${names}.`
        : `${count} active student(s) have low or negative session balances and need collection.`,
    };
  }
  return {
    title: `[${branchName}] ${count} học viên cần thu học phí`,
    body: names
      ? `Còn ít hoặc vượt số buổi học: ${names}.`
      : `Hiện có ${count} học viên đang học sắp hết buổi hoặc nợ buổi cần thu phí.`,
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

export async function findDueAdmissionsByBranch(
  database: DatabaseManager,
  today: string = todayVn(),
): Promise<readonly BranchReminderGroup[]> {
  const rows = await database
    .connection()
    .query.selectFrom('eduLienHe')
    .select(['id', 'hoTen', 'coSoId', 'ngayNhac', 'trangThai'])
    .where('trangThai', 'in', ['moi', 'dang_cham_soc'])
    .where('ngayNhac', 'is not', null)
    .where('ngayNhac', '<=', today)
    .orderBy('ngayNhac', 'asc')
    .execute();

  const grouped = new Map<number, { count: number; names: string[] }>();
  for (const row of rows) {
    const due = asText(row.ngayNhac).trim();
    if (!due) continue;
    const coSoId = Number(row.coSoId);
    const entry = grouped.get(coSoId) ?? { count: 0, names: [] };
    entry.count += 1;
    entry.names.push(asText(row.hoTen));
    grouped.set(coSoId, entry);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, entry]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count: entry.count,
    sampleNames: entry.names,
  }));
}

export async function findTuitionDueByBranch(
  database: DatabaseManager,
): Promise<readonly BranchReminderGroup[]> {
  const rows = await database
    .connection()
    .query.selectFrom('eduHocVien')
    .select(['id', 'ma', 'hoTen', 'coSoId', 'soBuoiConLai'])
    .where('trangThai', '=', 'dang_hoc')
    .where('soBuoiConLai', '<=', LOW_BALANCE_THRESHOLD)
    .orderBy('soBuoiConLai', 'asc')
    .execute();

  const grouped = new Map<number, { count: number; names: string[] }>();
  for (const row of rows) {
    const coSoId = Number(row.coSoId);
    const entry = grouped.get(coSoId) ?? { count: 0, names: [] };
    entry.count += 1;
    entry.names.push(`${asText(row.hoTen)} (${asText(row.ma)})`);
    grouped.set(coSoId, entry);
  }
  const names = await branchNamesMap(database, [...grouped.keys()]);
  return [...grouped.entries()].map(([coSoId, entry]) => ({
    coSoId,
    branchName: names.get(coSoId) || `#${coSoId}`,
    count: entry.count,
    sampleNames: entry.names,
  }));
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
  const groups = await findDueAdmissionsByBranch(database, today);
  let notificationsSent = 0;
  let branchesNotified = 0;
  let totalRecords = 0;

  for (const group of groups) {
    totalRecords += group.count;
    const recipients = await recipientsForBranch(database, group.coSoId, [
      'edu_quan_tri',
      'root',
    ]);
    if (recipients.length === 0) continue;

    await notifications.notify(ADMISSIONS_REMINDER_KIND, {
      to: recipients,
      data: {
        branchName: group.branchName,
        count: group.count,
        names: formatSampleNames(group.sampleNames),
        today,
      },
      target: { type: 'route', path: '/tuyen-sinh' },
      source: { type: 'eduCoSo', referenceId: String(group.coSoId) },
      idempotencyKey: options.occurrenceId
        ? `${ADMISSIONS_REMINDER_KIND}:${group.coSoId}:${options.occurrenceId}`
        : `${ADMISSIONS_REMINDER_KIND}:${today}:coSo:${group.coSoId}`,
    });
    notificationsSent += 1;
    branchesNotified += 1;
  }

  return { notificationsSent, branchesNotified, totalRecords };
}

export async function dispatchTuitionReminders(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly today?: string; readonly occurrenceId?: string } = {},
): Promise<DispatchSummary> {
  const today = options.today ?? todayVn();
  const groups = await findTuitionDueByBranch(database);
  let notificationsSent = 0;
  let branchesNotified = 0;
  let totalRecords = 0;

  for (const group of groups) {
    totalRecords += group.count;
    const recipients = await recipientsForBranch(database, group.coSoId, [
      'edu_quan_tri',
      'edu_ke_toan',
      'root',
    ]);
    if (recipients.length === 0) continue;

    await notifications.notify(TUITION_REMINDER_KIND, {
      to: recipients,
      data: {
        branchName: group.branchName,
        count: group.count,
        names: formatSampleNames(group.sampleNames),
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
