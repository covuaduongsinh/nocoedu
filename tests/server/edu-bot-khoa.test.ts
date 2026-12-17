// Its own file: a fresh application, so that the sign-in limit of the other bot tests does not apply.
import { expect } from 'vitest';

import {
  assign,
  BOT_KEY_GRANTS,
  botTool,
  botWithKey,
} from '../helpers/edu-bot.js';
import { adminSession, test } from '../helpers/edu.js';

test('a key cannot carry the write scope unless the account holds the write set while it is made', async ({
  testApp,
}) => {
  const admin = await adminSession(testApp);
  await expect(
    botWithKey(testApp, admin, { writeWhileMaking: false }),
  ).rejects.toThrow(/403.*KEY_SCOPE_EXCEEDS_YOURS/u);
});

test('a key made with the read scope only never writes, also after the write set is assigned', async ({
  testApp,
  request,
}) => {
  const admin = await adminSession(testApp);
  const [mcpGate] = BOT_KEY_GRANTS;
  const bot = await botWithKey(testApp, admin, {
    writeWhileMaking: false,
    grants: [
      mcpGate,
      {
        resource: { type: 'settings', id: 'edu.bot' },
        actions: [{ action: 'read' }],
      },
    ],
  });
  await assign(admin, 'edu_bot_ghi', bot.id);
  expect(
    await botTool(request, bot.secret, 'edu_bot_tao_viec', {
      noiDung: 'Việc thử',
      nguoiNhanId: bot.id,
      idempotencyKey: `${Date.now()}.${crypto.randomUUID()}`,
    }),
  ).toMatchObject({ ok: false, code: 'PERMISSION_DENIED' });
});
