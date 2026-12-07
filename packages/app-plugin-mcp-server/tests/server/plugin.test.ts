import { describe, expect, it } from 'vitest';

import mcpServerPlugin from '../../server/index.js';
import serviceProviders from '../../server/providers/index.js';
import { McpServerProvider } from '../../server/providers/mcp-server.js';
import routes from '../../server/routes/index.js';

describe('@nocobase/app-plugin-mcp-server', () => {
  it('declares its server contributions', () => {
    expect(mcpServerPlugin).toMatchObject({
      packageName: '@nocobase/app-plugin-mcp-server',
      serviceProviders,
      routes,
    });
    expect(serviceProviders).toContain(McpServerProvider);
    expect(mcpServerPlugin.database).toEqual({
      migrations: './database/migrations',
    });
  });
});
