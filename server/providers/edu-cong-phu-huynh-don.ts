import { schedulerServiceToken } from '@nocobase/app-plugin-scheduler/server/tokens';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import { databaseManagerToken } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';

import { purgeOldPortalAccess } from '../edu/cong-phu-huynh.js';

const TARGET_TYPE = 'app.edu-cong-phu-huynh-don';

/**
 * D4-01a: once a night, deletes the parent portal links and sessions that ended long enough ago (the periods are in
 * `server/edu/cong-phu-huynh.ts`). It runs whether the portal is on or off: it only ever deletes.
 */
export default class EduCongPhuHuynhDonProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-cong-phu-huynh-don';

  override async boot(): Promise<void> {
    // A runtime composed without the scheduler plugin has nothing to register with.
    if (!this.app.container.has(schedulerServiceToken)) return;
    const database = this.app.container.resolve(databaseManagerToken);
    const scheduler = this.app.container.resolve(schedulerServiceToken);
    scheduler.registerTarget<Record<string, never>>({
      type: TARGET_TYPE,
      title: 'Dọn link và phiên cổng phụ huynh cũ NocoEdu',
      validate: () => ({ valid: true }),
      async start() {
        const result = await purgeOldPortalAccess(database);
        return { state: 'completed', outcome: 'succeeded', result };
      },
    });
    scheduler.defineSchedule({
      key: 'edu.parent-portal-cleanup',
      title: 'Dọn link và phiên cổng phụ huynh cũ hằng ngày',
      description:
        'Xóa link đã hết hạn hoặc thu hồi quá 30 ngày và phiên đã kết thúc quá 7 ngày.',
      schedule: { cron: '55 2 * * *', timezone: 'Asia/Ho_Chi_Minh' },
      target: { type: TARGET_TYPE, config: {} },
    });
  }
}
