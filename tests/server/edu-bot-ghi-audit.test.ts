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
import { botTool, botWithKey } from '../helpers/edu-bot.js';
import { userWithRole } from '../helpers/edu.js';

// Each write of the assistant leaves who (the key and its account), which tool and which task, and never the text.
it('the audit trail of the assistant holds the tool and the task id, not the text', async () => {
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
              events.push(event);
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
    const request = app.request;
    const admin = await signIn(app, DEFAULT_ADMIN_CREDENTIALS);
    const bot = await botWithKey(app, admin, { keepWrite: true });
    const manager = await userWithRole(
      app,
      admin,
      'quan-ly',
      'edu_quan_ly_co_so',
    );
    const made = await botTool(request, bot.secret, 'edu_bot_tao_viec', {
      noiDung: 'Nội dung tuyệt mật',
      nguoiNhanId: manager.id,
      idempotencyKey: `${Date.now()}.${crypto.randomUUID()}`,
    });
    expect(made.ok).toBe(true);

    const rpc = events.filter(
      (event) =>
        event.resource === 'mcpServer' &&
        event.targets.some((target) => target.collection === 'eduViec'),
    );
    expect(rpc).toHaveLength(1);
    expect(rpc[0]?.targets).toEqual([
      { collection: 'eduViec', key: made.id },
      { collection: 'mcpTool', key: 'edu_bot_tao_viec' },
    ]);
    expect(rpc[0]?.actor).toMatchObject({ userId: bot.id });
    expect(JSON.stringify(events)).not.toContain('tuyệt mật');
  } finally {
    await app.close();
  }
});
