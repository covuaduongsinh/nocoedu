import { fileURLToPath } from 'node:url';

import { validateMigrations, validateSeeds } from '@nocobase/db';
import { describeMigration } from '@nocobase/app-testing/server';
import { describe, expect, it } from 'vitest';

const migrationsDirectory = fileURLToPath(
  new URL('../../database/migrations', import.meta.url),
);
const seedsDirectory = fileURLToPath(
  new URL('../../database/seeds', import.meta.url),
);
const migrations = [
  {
    packageName: '@nocobase/app-plugin-mcp-server',
    directory: migrationsDirectory,
  },
];

describe('@nocobase/app-plugin-mcp-server', () => {
  it('loads its migrations and seeds', async () => {
    await expect(
      validateMigrations(migrationsDirectory),
    ).resolves.toBeInstanceOf(Array);
    await expect(validateSeeds(seedsDirectory)).resolves.toBeInstanceOf(Array);
  });
});

describeMigration('202612070001_mcp_server_settings', {
  sources: migrations,
  up: async ({ expectCollection }) => {
    await expectCollection('mcpServerSettings').toHaveField('key', {
      type: 'string',
      nullable: false,
      length: 64,
    });
    await expectCollection('mcpServerSettings').toHaveField('enabled', {
      type: 'boolean',
      nullable: false,
    });
    await expectCollection('mcpServerSettings').toHaveField('readOnly', {
      type: 'boolean',
      nullable: false,
    });
    await expectCollection('mcpServerSettings').toHaveField('maxPageSize', {
      type: 'integer',
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('mcpServerSettings').not.toExist();
  },
});
