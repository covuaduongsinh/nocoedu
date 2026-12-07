import { authorizationToken } from '@nocobase/app-plugin-authorization';
import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import {
  operationTableViewAccess,
  registerTableViewPermissions,
  tableViewSourcesToken,
} from '@nocobase/app-plugin-table-views/server';
import { ServiceProvider } from '@nocobase/service-provider';

import {
  canThuTableSource,
  hocVienTableSource,
  lopTableSource,
  thanhToanTableSource,
} from '../../shared/edu-table-sources.js';

/** Registers NocoEdu table-view sources and permission entries without mutating existing seeded permission sets. */
export default class EduTableViewsProvider extends ServiceProvider<AppPluginApplication> {
  override readonly name = 'edu-table-views';
  private readonly unregister: (() => void)[] = [];

  override async boot(): Promise<void> {
    // A runtime composed without these plugins has nothing to register with.
    if (
      !this.app.container.has(authorizationToken) ||
      !this.app.container.has(tableViewSourcesToken)
    )
      return;
    const authz = this.app.container.resolve(authorizationToken);
    const sources = this.app.container.resolve(tableViewSourcesToken);

    registerTableViewPermissions(authz);

    this.unregister.push(
      sources.register(
        lopTableSource,
        operationTableViewAccess({
          read: {
            resource: { type: 'composite', id: 'edu.lop' },
            action: 'view',
          },
        }),
      ),
      sources.register(
        canThuTableSource,
        operationTableViewAccess({
          read: {
            resource: { type: 'composite', id: 'edu.hocVien' },
            action: 'view',
          },
        }),
      ),
      sources.register(
        hocVienTableSource,
        operationTableViewAccess({
          read: {
            resource: { type: 'composite', id: 'edu.hocVien' },
            action: 'view',
          },
        }),
      ),
      sources.register(
        thanhToanTableSource,
        operationTableViewAccess({
          read: {
            resource: { type: 'composite', id: 'edu.thanhToan' },
            action: 'view',
          },
        }),
      ),
    );
  }

  override async shutdown(): Promise<void> {
    while (this.unregister.length > 0) {
      this.unregister.pop()?.();
    }
  }
}
