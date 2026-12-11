import type {
  NotificationKindData,
  NotificationService,
  NotificationTemplateContent,
} from '@nocobase/app-plugin-notification/server';
import type { DatabaseManager } from '@nocobase/db';

import { allForgotten } from './buoi-quen.js';
import { overdueCashFunds } from './dem-quy.js';
import { loadRule } from './luat-nhac.js';
import { asText } from './names.js';
import { countStudentGroups } from './nhom-hoc-vien.js';
import { holdersOf, type DispatchSummary } from './reminders.js';
import { todayVn } from './so-du.js';

/**
 * The Monday morning message (V-20): how the school stands, in counts only — no money and no name, because it shows on
 * a locked phone screen. Off until the administrator turns it on.
 */
export const WEEKLY_SUMMARY_KIND = 'edu.weekly-summary';

export function renderWeeklySummaryContent({
  locale,
  data,
}: {
  readonly locale: string;
  readonly data: NotificationKindData;
}): NotificationTemplateContent {
  const n = (key: string) => asText(data[key] ?? 0);
  if (locale.startsWith('zh'))
    return {
      title: `本周：${n('attending')} 名学员实际在读，${n('stopped')} 名停止到课`,
      body: `从未上课：${n('never')} · 保留/暂停：${n('paused')} · 未点名课程：${n('unmarked')} · 超过 7 天未盘点的现金账户：${n('funds')}`,
    };
  if (locale.startsWith('en'))
    return {
      title: `This week: ${n('attending')} attending, ${n('stopped')} stopped coming`,
      body: `Never attended: ${n('never')} · On hold: ${n('paused')} · Unmarked sessions: ${n('unmarked')} · Cash funds not counted: ${n('funds')}`,
    };
  return {
    title: `Tuần này: ${n('attending')} em học thật, ${n('stopped')} em ngừng đến`,
    body: `Chưa học buổi nào: ${n('never')} · Bảo lưu/tạm nghỉ: ${n('paused')} · Buổi chưa điểm danh: ${n('unmarked')} · Két quá 7 ngày chưa đếm: ${n('funds')}`,
  };
}

export async function dispatchWeeklySummary(
  database: DatabaseManager,
  notifications: NotificationService,
  options: { readonly now?: Date } = {},
): Promise<DispatchSummary> {
  const now = options.now ?? new Date();
  const rule = await loadRule(database, 'tin_thu_hai');
  const people = rule.batDat ? await holdersOf(database, rule.nguoiNhan) : [];
  if (people.length === 0)
    return { notificationsSent: 0, branchesNotified: 0, totalRecords: 0 };
  const q = database.connection().query;
  const today = todayVn(now);
  const students = await q
    .selectFrom('eduHocVien')
    .select(['id', 'coSoId', 'trangThai'])
    .where('trangThai', 'in', ['dang_hoc', 'tam_nghi'])
    .execute();
  const { total, byBranch } = await countStudentGroups(
    database,
    students,
    today,
  );
  const data = {
    attending: total.hocThat,
    stopped: total.ngungDen,
    never: total.chuaHoc,
    paused: total.baoLuu,
    unmarked: (await allForgotten(q, now)).length,
    funds: (await overdueCashFunds(q, today)).length,
  };
  for (const userId of people)
    await notifications.notify(WEEKLY_SUMMARY_KIND, {
      to: [userId],
      data,
      target: { type: 'route', path: '/bao-cao' },
      source: { type: 'eduHocVien', referenceId: today },
      idempotencyKey: `${WEEKLY_SUMMARY_KIND}:${today}:${userId}`,
    });
  return {
    notificationsSent: people.length,
    branchesNotified: byBranch.size,
    totalRecords: total.tongHocVien,
  };
}
