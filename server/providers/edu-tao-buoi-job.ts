import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { todayVn } from '../edu/so-du.js';
import { createUpcomingSessions } from '../edu/tao-buoi.js';

const TARGET_TYPE = 'app.edu-tao-buoi';

/**
 * V-07: once a night, the sessions of the next 14 days are created from the timetables, for the branches that have it
 * on (`eduCoSo.tuTaoBuoiTuNgay`). The button of the class still works.
 */
export default class EduTaoBuoiJobProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-tao-buoi-job';

  override async boot(): Promise<void> {
    // A runtime composed without the scheduler plugin has nothing to register with.
    if (!this.app.container.has(schedulerServiceToken)) return;
    const database = this.app.container.resolve(databaseManagerToken);
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget<Record<string, never>>({
      type: TARGET_TYPE,
      title: 'Tạo buổi học NocoEdu theo lịch lớp',
      validate: () => ({ valid: true }),
      async start() {
        const done = await createUpcomingSessions(database, todayVn());
        // Ids only: the classes that failed are tried again the next night.
        if (done.failed.length > 0)
          throw new Error(`Classes not processed: ${done.failed.join(', ')}`);
        return {
          state: 'completed',
          outcome: 'succeeded',
          result: { created: done.created },
        };
      },
    });
    scheduler.defineSchedule({
      key: 'edu.session-generation',
      title: 'Tạo buổi học theo lịch lớp hằng đêm',
      description:
        'Tạo buổi học của 14 ngày tới cho các cơ sở đã bật. Buổi đã hoãn hoặc hủy không tạo lại.',
      schedule: { cron: '30 0 * * *', timezone: 'Asia/Ho_Chi_Minh' },
      target: { type: TARGET_TYPE, config: {} },
    });
  }
}
