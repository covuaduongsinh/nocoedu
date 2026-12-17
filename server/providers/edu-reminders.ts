import {
  notificationServiceToken,
  notificationTemplateRegistryToken,
} from '@nocobase/app-plugin-notification/server';
import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  ADMISSIONS_REMINDER_KIND,
  BIRTHDAY_REMINDER_KIND,
  COMPLAINT_REMINDER_KIND,
  FORGOTTEN_ATTENDANCE_KIND,
  FREEZE_UNTOLD_REMINDER_KIND,
  TASK_ASSIGNED_KIND,
  TASK_DONE_KIND,
  TUITION_REMINDER_KIND,
  dispatchAdmissionsReminders,
  dispatchBirthdayReminders,
  dispatchComplaintReminders,
  dispatchForgottenAttendanceReminders,
  dispatchFreezeUntoldReminders,
  dispatchTuitionReminders,
  renderAdmissionsReminderContent,
  renderBirthdayReminderContent,
  renderComplaintReminderContent,
  renderForgottenAttendanceContent,
  renderFreezeUntoldReminderContent,
  renderTaskAssignedContent,
  renderTaskDoneContent,
  renderTuitionReminderContent,
} from '../edu/reminders.js';
import { portalOn } from '../edu/cong-phu-huynh.js';
import {
  WEEKLY_SUMMARY_KIND,
  dispatchWeeklySummary,
  renderWeeklySummaryContent,
} from '../edu/tin-thu-hai.js';
import { RENEWAL_KIND, renderRenewalRequestContent } from '../edu/gia-han.js';

const REMINDER_TARGET_TYPE = 'app.edu-reminders';

/** Registers NocoEdu Web Push + In-App notification kinds and scheduled daily reminders. */
export default class EduRemindersProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-reminders';
  private readonly unregister: (() => void)[] = [];

  override async boot(): Promise<void> {
    // A runtime composed without the notification plugin has nothing to register with.
    if (
      !this.app.container.has(notificationTemplateRegistryToken) ||
      !this.app.container.has(notificationServiceToken)
    )
      return;
    const database = this.app.container.resolve(databaseManagerToken);
    const registry = this.app.container.resolve(
      notificationTemplateRegistryToken,
    );
    const notifications = this.app.container.resolve(notificationServiceToken);

    this.unregister.push(
      registry.register({
        id: ADMISSIONS_REMINDER_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Nhắc việc tuyển sinh đến hạn',
        trigger: 'Lịch tự động 08:00 mỗi ngày (Asia/Ho_Chi_Minh)',
        recipients: 'Quản lý cơ sở phụ trách và Quản trị hệ thống',
        businessRule:
          'Gửi khi có liên hệ tuyển sinh trạng thái mới / đang chăm sóc có ngày nhắc <= hôm nay.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'branchName', description: 'Tên cơ sở' },
          { name: 'count', description: 'Số liên hệ đến hạn' },
          { name: 'names', description: 'Danh sách phụ huynh tiêu biểu' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderAdmissionsReminderContent,
        sample: {
          branchName: 'Cơ sở Mẫu 1',
          count: 2,
          names: 'Phụ huynh An, Phụ huynh Bình',
        },
      }),
      registry.register({
        id: TUITION_REMINDER_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Cảnh báo học phí cần thu',
        trigger: 'Lịch tự động 08:30 mỗi ngày (Asia/Ho_Chi_Minh)',
        recipients: 'Quản lý cơ sở, Kế toán và Quản trị hệ thống',
        businessRule:
          'Gửi khi có học viên đang học đạt ngưỡng cần thu học phí (còn <= 2 buổi hoặc nợ buổi).',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'branchName', description: 'Tên cơ sở' },
          { name: 'count', description: 'Số học viên cần thu' },
          { name: 'names', description: 'Danh sách học viên tiêu biểu' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderTuitionReminderContent,
        sample: {
          branchName: 'Cơ sở Mẫu 1',
          count: 3,
          names: 'Nguyễn Văn A (HS001), Trần Thị B (HS002)',
        },
      }),
      registry.register({
        id: BIRTHDAY_REMINDER_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Sinh nhật học viên',
        trigger: 'Lịch tự động 07:00 mỗi ngày (Asia/Ho_Chi_Minh)',
        recipients: 'Quản lý cơ sở phụ trách và Quản trị hệ thống',
        businessRule:
          'Gửi khi có học viên đang học có sinh nhật đúng mốc ngày đã cấu hình. Chỉ tên gọi và lớp, không có năm sinh.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'branchName', description: 'Tên cơ sở' },
          { name: 'count', description: 'Số học viên' },
          { name: 'names', description: 'Tên gọi và lớp' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderBirthdayReminderContent,
        sample: {
          branchName: 'Cơ sở Mẫu 1',
          count: 2,
          names: 'An (Lớp Mẫu 1), Bình (Lớp Mẫu 2)',
        },
      }),
      registry.register({
        id: COMPLAINT_REMINDER_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Phản ánh quá hạn xử lý',
        trigger: 'Lịch tự động 08:15 mỗi ngày (Asia/Ho_Chi_Minh)',
        recipients: 'Quản lý cơ sở phụ trách và Quản trị hệ thống',
        businessRule:
          'Gửi khi có phản ánh chưa giải quyết đã quá hạn xử lý. Chỉ có số đếm.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'branchName', description: 'Tên cơ sở' },
          { name: 'count', description: 'Số phản ánh quá hạn' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderComplaintReminderContent,
        sample: { branchName: 'Cơ sở Mẫu 1', count: 2 },
      }),
      registry.register({
        id: FREEZE_UNTOLD_REMINDER_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Bảo lưu sắp hết hạn chưa báo phụ huynh',
        trigger: 'Lịch tự động 08:10 mỗi ngày (Asia/Ho_Chi_Minh)',
        recipients: 'Quản trị hệ thống',
        businessRule:
          'Gửi khi bảo lưu còn không quá 3 ngày mà chưa ai liên lạc được với phụ huynh. Chỉ có số đếm.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'branchName', description: 'Tên cơ sở' },
          { name: 'count', description: 'Số bảo lưu chưa báo' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderFreezeUntoldReminderContent,
        sample: { branchName: 'Cơ sở Mẫu 1', count: 1 },
      }),
      registry.register({
        id: TASK_ASSIGNED_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Được giao việc cần xử lý',
        trigger: 'Khi có người giao một việc cho mình ở trang Việc cần xử lý',
        recipients: 'Người được giao việc',
        businessRule:
          'Gửi ngay khi việc được tạo cho người khác. Chỉ có hạn xử lý, không có nội dung việc.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'hanXuLy', description: 'Hạn xử lý (có thể trống)' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderTaskAssignedContent,
        sample: { hanXuLy: '2027-01-15' },
      }),
      registry.register({
        id: TASK_DONE_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Việc đã giao được đóng',
        trigger: 'Khi trợ lý AI đóng một việc bạn đã giao',
        recipients: 'Người giao việc',
        businessRule:
          'Gửi ngay khi việc được đóng. Không có nội dung việc hay kết quả.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderTaskDoneContent,
        sample: {},
      }),
      registry.register({
        id: FORGOTTEN_ATTENDANCE_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Buổi dạy chưa điểm danh',
        trigger: 'Lịch tự động 21:00 mỗi ngày (Asia/Ho_Chi_Minh)',
        recipients: 'Huấn luyện viên và trợ giảng của buổi',
        businessRule:
          'Gửi khi buổi đã kết thúc hơn 2 giờ mà chưa điểm danh. Chỉ có số buổi.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [{ name: 'count', description: 'Số buổi chưa điểm danh' }],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderForgottenAttendanceContent,
        sample: { count: 2 },
      }),
      registry.register({
        id: WEEKLY_SUMMARY_KIND,
        contributor: 'nocoedu',
        contributorLabel: 'NocoEdu',
        categoryKey: 'edu-reminders',
        category: 'Nhắc việc NocoEdu',
        name: 'Tin tổng hợp sáng thứ Hai',
        trigger: 'Lịch tự động 08:00 thứ Hai (Asia/Ho_Chi_Minh)',
        recipients: 'Quản trị hệ thống',
        businessRule: 'Tắt đến khi bật. Chỉ có số đếm, không tiền, không tên.',
        locales: ['vi-VN', 'en-US', 'zh-CN'],
        languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
        variables: [
          { name: 'attending', description: 'Số em học thật' },
          { name: 'stopped', description: 'Số em ngừng đến' },
          { name: 'never', description: 'Số em chưa học buổi nào' },
          { name: 'paused', description: 'Số em bảo lưu hoặc tạm nghỉ' },
          { name: 'unmarked', description: 'Số buổi chưa điểm danh' },
          { name: 'funds', description: 'Số két quá 7 ngày chưa đếm' },
        ],
        channels: { 'in-app': 'required', 'web-push': 'on' },
        content: renderWeeklySummaryContent,
        sample: {
          attending: 150,
          stopped: 8,
          never: 3,
          paused: 5,
          unmarked: 2,
          funds: 1,
        },
      }),
    );

    // A renewal request comes from the parent portal (D4-05): with the portal off the kind is not listed. In the
    // application only: it names a child, so it never shows on a locked phone screen (web push).
    if (portalOn())
      this.unregister.push(
        registry.register({
          id: RENEWAL_KIND,
          contributor: 'nocoedu',
          contributorLabel: 'NocoEdu',
          categoryKey: 'edu-reminders',
          category: 'Nhắc việc NocoEdu',
          name: 'Phụ huynh đề nghị gia hạn',
          trigger: 'Khi phụ huynh gửi đề nghị gia hạn trên cổng phụ huynh',
          recipients: 'Quản lý cơ sở của học viên, Kế toán và Quản trị',
          businessRule:
            'Gửi ngay khi có đề nghị mới. Chỉ có mã học viên và tên viết tắt.',
          locales: ['vi-VN', 'en-US', 'zh-CN'],
          languagePolicy: 'Gửi theo ngôn ngữ ưu tiên của từng người nhận',
          variables: [
            { name: 'studentCode', description: 'Mã học viên' },
            { name: 'studentName', description: 'Tên viết tắt' },
          ],
          channels: { 'in-app': 'required' },
          content: renderRenewalRequestContent,
          sample: { studentCode: 'HS00001', studentName: 'Nguyễn V. An' },
        }),
      );

    if (this.app.container.has(schedulerServiceToken)) {
      const scheduler = this.app.container.resolve(schedulerServiceToken);
      scheduler.registerTarget<{ readonly kind: string }>({
        type: REMINDER_TARGET_TYPE,
        title: 'Nhắc việc tuyển sinh & học phí NocoEdu',
        validate(config) {
          if (
            config === null ||
            typeof config !== 'object' ||
            Array.isArray(config)
          ) {
            return { valid: false, reason: 'config-must-be-an-object' };
          }
          const kind = (config as { kind?: unknown }).kind;
          if (
            kind !== 'admissions-due' &&
            kind !== 'tuition-collection-due' &&
            kind !== 'student-birthday' &&
            kind !== 'complaint-overdue' &&
            kind !== 'attendance-forgotten' &&
            kind !== 'weekly-summary' &&
            kind !== 'freeze-untold'
          ) {
            return { valid: false, reason: 'unsupported-reminder-kind' };
          }
          return { valid: true };
        },
        async start(config, context) {
          const options = { occurrenceId: context.occurrenceId };
          const summary =
            config.kind === 'weekly-summary'
              ? await dispatchWeeklySummary(database, notifications)
              : config.kind === 'attendance-forgotten'
                ? await dispatchForgottenAttendanceReminders(
                    database,
                    notifications,
                  )
                : config.kind === 'admissions-due'
                  ? await dispatchAdmissionsReminders(
                      database,
                      notifications,
                      options,
                    )
                  : config.kind === 'student-birthday'
                    ? await dispatchBirthdayReminders(database, notifications)
                    : config.kind === 'complaint-overdue'
                      ? await dispatchComplaintReminders(
                          database,
                          notifications,
                        )
                      : config.kind === 'freeze-untold'
                        ? await dispatchFreezeUntoldReminders(
                            database,
                            notifications,
                          )
                        : await dispatchTuitionReminders(
                            database,
                            notifications,
                            options,
                          );
          return {
            state: 'completed',
            outcome: 'succeeded',
            result: {
              notificationsSent: summary.notificationsSent,
              branchesNotified: summary.branchesNotified,
              totalRecords: summary.totalRecords,
            },
          };
        },
      });

      scheduler.defineSchedule({
        key: 'edu.admissions-due',
        title: 'Nhắc việc tuyển sinh đến hạn hằng ngày',
        description:
          'Gửi thông báo trong app & Web Push khi có liên hệ tuyển sinh đến hạn gọi lại.',
        schedule: { cron: '0 8 * * *', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'admissions-due' },
        },
      });

      scheduler.defineSchedule({
        key: 'edu.student-birthday',
        title: 'Nhắc sinh nhật học viên hằng ngày',
        description:
          'Gửi thông báo trong app & Web Push khi có học viên đang học đến sinh nhật.',
        schedule: { cron: '0 7 * * *', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'student-birthday' },
        },
      });

      scheduler.defineSchedule({
        key: 'edu.complaint-overdue',
        title: 'Nhắc phản ánh quá hạn hằng ngày',
        description:
          'Gửi thông báo trong app & Web Push khi có phản ánh quá hạn xử lý.',
        schedule: { cron: '15 8 * * *', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'complaint-overdue' },
        },
      });

      scheduler.defineSchedule({
        key: 'edu.attendance-forgotten',
        title: 'Nhắc huấn luyện viên buổi chưa điểm danh',
        description:
          'Gửi thông báo trong app & Web Push cho huấn luyện viên còn buổi chưa điểm danh (tắt đến khi bật ở Nhắc việc).',
        schedule: { cron: '0 21 * * *', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'attendance-forgotten' },
        },
      });

      scheduler.defineSchedule({
        key: 'edu.weekly-summary',
        title: 'Tin tổng hợp sáng thứ Hai',
        description:
          'Gửi cho Quản trị các số đếm trong tuần (tắt đến khi bật ở Nhắc việc).',
        schedule: { cron: '0 8 * * 1', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'weekly-summary' },
        },
      });

      scheduler.defineSchedule({
        key: 'edu.freeze-untold',
        title: 'Nhắc bảo lưu sắp hết hạn chưa báo phụ huynh',
        description:
          'Gửi thông báo cho Quản trị khi bảo lưu sắp hết hạn mà chưa báo được phụ huynh.',
        schedule: { cron: '10 8 * * *', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'freeze-untold' },
        },
      });

      scheduler.defineSchedule({
        key: 'edu.tuition-collection-due',
        title: 'Cảnh báo danh sách học phí cần thu hằng ngày',
        description:
          'Gửi thông báo trong app & Web Push danh sách học viên sắp hết buổi hoặc nợ buổi.',
        schedule: { cron: '30 8 * * *', timezone: 'Asia/Ho_Chi_Minh' },
        target: {
          type: REMINDER_TARGET_TYPE,
          config: { kind: 'tuition-collection-due' },
        },
      });
    }
  }

  override async shutdown(): Promise<void> {
    while (this.unregister.length > 0) {
      this.unregister.pop()?.();
    }
  }
}
