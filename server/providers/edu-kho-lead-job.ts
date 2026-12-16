import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { recallIdleLeads } from '../edu/kho-lead.js';
import { todayVn } from '../edu/so-du.js';

const TARGET_TYPE = 'app.edu-kho-lead';

/**
 * G5: once a night, the leads that stayed with their person in charge without a logged talk go back in the pool of their
 * branch. **It does nothing for a branch until that branch has `eduCoSo.thuHoiLeadSauNgay` set** (empty everywhere
 * until the club agrees its rule), and it puts back at most `RECALL_LIMIT` leads a night. The schedule can be paused or
 * run by hand on the Scheduled tasks page.
 */
export default class EduKhoLeadJobProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-kho-lead-job';

  override async boot(): Promise<void> {
    // A runtime composed without the scheduler plugin has nothing to register with.
    if (!this.app.container.has(schedulerServiceToken)) return;
    const database = this.app.container.resolve(databaseManagerToken);
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget<Record<string, never>>({
      type: TARGET_TYPE,
      title: 'Thu hồi lead để lâu NocoEdu',
      validate: () => ({ valid: true }),
      async start() {
        const recalled = await recallIdleLeads(database, todayVn(), new Date());
        // A count only: no name or phone of a family in a job result.
        return {
          state: 'completed',
          outcome: 'succeeded',
          result: { soLeadThuHoi: recalled },
        };
      },
    });
    scheduler.defineSchedule({
      key: 'edu.lead-recall',
      title: 'Thu hồi lead để lâu hằng đêm',
      description:
        'Lead đã nhận mà quá số ngày quy định không có liên hệ nào được ghi thì quay về kho của cơ sở. Chỉ chạy cho cơ sở đã đặt số ngày; mọi cơ sở đang để trống.',
      schedule: { cron: '30 1 * * *', timezone: 'Asia/Ho_Chi_Minh' },
      target: { type: TARGET_TYPE, config: {} },
    });
  }
}
