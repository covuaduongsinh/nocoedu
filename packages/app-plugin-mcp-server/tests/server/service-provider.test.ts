import { ServiceContainer } from '@nocobase/service-provider';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { McpServerProvider } from '../../server/providers/mcp-server.js';
import { DefaultMcpServerService } from '../../server/services/mcp-server.js';
import { mcpServerServiceToken } from '../../server/tokens.js';

describe('@nocobase/app-plugin-mcp-server', () => {
  it('registers its service lazily and allows registering extension tools', async () => {
    const container = new ServiceContainer();
    const provider = new McpServerProvider({ container });

    expect(provider.name).toBe('@nocobase/app-plugin-mcp-server');
    expect(container.resolveIfCreated(mcpServerServiceToken)).toBeUndefined();

    provider.register();

    const service = container.resolve(mcpServerServiceToken);
    expect(service).toBeInstanceOf(DefaultMcpServerService);
    expect(container.resolve(mcpServerServiceToken)).toBe(service);

    const tools = service.listTools();
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        'nb_list_collections',
        'nb_describe_collection',
        'nb_query_records',
        'nb_get_record',
        'nb_create_record',
        'nb_update_record',
        'nb_delete_record',
        'nb_list_api_endpoints',
        'nb_call_api',
      ]),
    );

    const unregister = service.registerTool('custom_ping', {
      description: 'Test extension tool',
      readOnlyHint: true,
      inputSchema: z.object({ ping: z.string() }),
      execute: ({ ping }) => ({ pong: ping }),
    });
    expect(service.listTools().some((t) => t.name === 'custom_ping')).toBe(
      true,
    );
    unregister();
    expect(service.listTools().some((t) => t.name === 'custom_ping')).toBe(
      false,
    );

    const settings = await service.getSettings();
    expect(settings.enabled).toBe(true);
    expect(settings.readOnly).toBe(true);
    expect(settings.maxPageSize).toBe(50);
  });
});
