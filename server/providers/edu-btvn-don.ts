import { concurrencyServiceToken } from '@nocobase/app-plugin-concurrency/server';
import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { purgeOldHomework } from '../edu/btvn-don.js';
import { BTVN_LOCK } from '../routes/edu-btvn.js';

const TARGET_TYPE = 'app.edu-btvn-don';

/**
 * D3-06: once a night, deletes the homework links that ran out and the work of homework nobody has used for months
 * (the periods are in `server/edu/btvn-don.ts`). It runs whether the feature is on or off: it only ever deletes.
 */
export default class EduBtvnDonProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-btvn-don';

  override async boot(): Promise<void> {
    // A runtime composed without the scheduler plugin has nothing to register with.
    if (!this.app.container.has(schedulerServiceToken)) return;
    const database = this.app.container.resolve(databaseManagerToken);
    const concurrency = this.app.container.resolve(concurrencyServiceToken);
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget<Record<string, never>>({
      type: TARGET_TYPE,
      title: 'Dọn BTVN qua link cũ NocoEdu',
      validate: () => ({ valid: true }),
      async start() {
        // The lock the coach's "make links" holds, so a new link is never made on a homework being cleared.
        const executor = await (
          await concurrency.getManager()
        ).createSynchronous(BTVN_LOCK);
        let done = { soLink: 0, soBtvn: 0, soLuotLam: 0 };
        await executor.run(async () => {
          done = await purgeOldHomework(database);
        });
        return { state: 'completed', outcome: 'succeeded', result: done };
      },
    });
    scheduler.defineSchedule({
      key: 'edu.homework-cleanup',
      title: 'Dọn BTVN qua link cũ hằng ngày',
      description:
        'Xóa link hết hạn hoặc đã thu hồi quá 30 ngày và bài làm của BTVN không dùng quá 180 ngày.',
      schedule: { cron: '45 2 * * *', timezone: 'Asia/Ho_Chi_Minh' },
      target: { type: TARGET_TYPE, config: {} },
    });
  }
}
