import path from 'node:path';

import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { auditServiceToken, type AuditEvent } from '@nocobase/audit';
import { defineStandaloneServer } from '@nocobase/app-server/node';
import {
  resolveAppRuntime,
  startApplicationInScope,
} from '@nocobase/app-server/runtime';
import { createTestApp } from '@nocobase/app-testing/server';
import { expect, it } from 'vitest';

import { createApp } from '../../server/app.js';
import appRuntime from '../../server/runtime.js';
import { post } from '../helpers/edu.js';

// E-01: the text of a task is free text about families and staff. Even with body capture switched on for the whole
// application, the audit trail of the to-do list holds the ids only.
it('the audit trail of the to-do list never holds the text of a task or the reason it was closed', async () => {
  const events: AuditEvent[] = [];
  const app = await createTestApp({
    createServer: defineStandaloneServer({
      rootDir: path.resolve(import.meta.dirname, '../..'),
      appRuntime,
      async createServer(scope) {
        const runtime = await resolveAppRuntime(appRuntime, scope);
        const appInstance = createApp(runtime);
        appInstance.container.resolve(auditServiceToken).registerDriver({
          name: 'memory',
          createTransport: () => ({
            write(event) {
              if (event.resource.startsWith('edu')) events.push(event);
            },
          }),
        });
        return startApplicationInScope(scope, appInstance);
      },
    }).create,
    config: {
      app: { publicOrigin: 'http://localhost' },
      audit: {
        enabled: true,
        autoDetect: true,
        // The worst case: bodies captured wherever a route allows it.
        captureBody: true,
        transports: { capture: { driver: 'memory' } },
      },
      auth: {
        secret: 'test-auth-secret-at-least-32-characters',
        trustedOrigins: ['http://localhost'],
      },
      users: { initialAdmin: DEFAULT_ADMIN_CREDENTIALS },
    },
  });

  try {
    const admin = await signIn(app, DEFAULT_ADMIN_CREDENTIALS);
    const created = await post(admin, '/viec/tao', {
      noiDung: 'Gọi nhà Học viên Mẫu về chuyện riêng',
    });
    expect(created.status).toBe(201);
    const { id } = ((await created.json()) as { data: { id: number } }).data;
    expect(
      (await post(admin, '/viec/xong', { id, lyDo: 'Lý do riêng tư' })).status,
    ).toBe(200);

    const mine = events.filter((event) => event.resource === 'eduViec');
    expect(mine.map((event) => event.action)).toEqual([
      'createTask',
      'closeTask',
    ]);
    for (const event of mine)
      expect(event.targets).toEqual([{ collection: 'eduViec', key: id }]);
    const written = JSON.stringify(mine);
    expect(written).not.toContain('chuyện riêng');
    expect(written).not.toContain('Lý do riêng tư');
  } finally {
    await app.close();
  }
});
