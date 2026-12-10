import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { expireOverdueFreezes } from '../edu/bao-luu.js';
import { todayVn } from '../edu/so-du.js';

const TARGET_TYPE = 'app.edu-bao-luu';

/**
 * L4-1: once a night, the freezes past their deadline lose their sessions (decision 17: no refund, no extension). The
 * schedule can be paused or run by hand on the Scheduled tasks page; the button of the freeze tab still works.
 */
export default class EduBaoLuuJobProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-bao-luu-job';

  override async boot(): Promise<void> {
    // A runtime composed without the scheduler plugin has nothing to register with.
    if (!this.app.container.has(schedulerServiceToken)) return;
    const database = this.app.container.resolve(databaseManagerToken);
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget<Record<string, never>>({
      type: TARGET_TYPE,
      title: 'Xử lý bảo lưu quá hạn NocoEdu',
      validate: () => ({ valid: true }),
      async start() {
        const done = await expireOverdueFreezes(database, todayVn());
        // Ids and error codes only: the ones that failed are tried again the next night.
        if (done.loi.length > 0)
          throw new Error(
            `Freezes not processed: ${done.loi.map((f) => `${f.id} (${f.ma})`).join(', ')}`,
          );
        return {
          state: 'completed',
          outcome: 'succeeded',
          result: {
            soBaoLuu: done.soBaoLuu,
            soBuoiMat: done.soBuoiMat,
            // Past their deadline but the student is no longer paused: somebody has to look at them.
            boQua: done.boQua,
          },
        };
      },
    });
    scheduler.defineSchedule({
      key: 'edu.freeze-expiry',
      title: 'Xử lý bảo lưu quá hạn hằng ngày',
      description:
        'Bảo lưu quá hạn mà học viên chưa học lại thì mất số buổi (không hoàn tiền).',
      schedule: { cron: '15 0 * * *', timezone: 'Asia/Ho_Chi_Minh' },
      target: { type: TARGET_TYPE, config: {} },
    });
  }
}
