// Its own file: a fresh application, so that the sign-in limit of the other bot tests does not apply.
import { expect } from 'vitest';

import { botWithKey } from '../helpers/edu-bot.js';
import { adminSession, test } from '../helpers/edu.js';

test('a key cannot carry the write scope unless the account holds the write set while it is made', async ({
  testApp,
}) => {
  const admin = await adminSession(testApp);
  await expect(
    botWithKey(testApp, admin, { writeWhileMaking: false }),
  ).rejects.toThrow(/403.*KEY_SCOPE_EXCEEDS_YOURS/u);
});
