import { defineSeed } from '@nocobase/db';
import { encodeAuthorizationTitle } from '@nocobase/authorization/core';

/**
 * Creates the two sets of the AI assistant account (PLAN-DSC-EDU-MAUSBOT-17): `edu_bot` to come through the MCP gate
 * and read with the bot tools, `edu_bot_ghi` to write with them. Neither opens a table or a page. A set that already
 * exists is left alone and nothing is assigned to anybody. Written out literally: a seed is loaded on its own and must
 * not import application code.
 */
const SETS = [
  {
    key: 'edu_bot',
    title: 'NocoEdu - Trợ lý AI (đọc)',
    grants: [
      {
        resource: { type: 'settings', id: 'mcpServer.configuration' },
        actions: [{ action: 'use' }],
      },
      {
        resource: { type: 'settings', id: 'edu.bot' },
        actions: [{ action: 'read' }],
      },
    ],
  },
  {
    key: 'edu_bot_ghi',
    title: 'NocoEdu - Trợ lý AI (ghi)',
    grants: [
      {
        resource: { type: 'settings', id: 'edu.bot' },
        actions: [{ action: 'write' }],
      },
    ],
  },
];

export default defineSeed({
  name: '202612170001_edu_bot_grant',
  transaction: true,
  async run({ query }) {
    for (const set of SETS) {
      const existing = await query
        .selectFrom('authorizationPermissionSets')
        .select('id')
        .where('key', '=', set.key)
        .executeTakeFirst();
      if (existing) continue;
      const now = new Date();
      await query
        .insertInto('authorizationPermissionSets')
        .values({
          id: set.key,
          key: set.key,
          title: encodeAuthorizationTitle(set.title),
          grants: JSON.stringify(set.grants),
          createdAt: now,
          updatedAt: now,
        })
        .execute();
    }
  },
});
