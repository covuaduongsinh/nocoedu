import { authorizationToken } from '@nocobase/app-plugin-authorization';
import { databaseManagerToken } from '@nocobase/db';
import {
  ServiceProvider,
  type ServiceContainer,
} from '@nocobase/service-provider';

import { DefaultMcpServerService } from '../services/mcp-server.js';
import {
  MCP_PLUGIN_PACKAGE,
  MCP_SETTINGS_ID,
  mcpServerServiceToken,
} from '../tokens.js';

export interface McpServerProviderApplication {
  readonly container: ServiceContainer;
}

export class McpServerProvider extends ServiceProvider<McpServerProviderApplication> {
  public readonly name: string = MCP_PLUGIN_PACKAGE;

  public override register(): void {
    this.app.container.singleton(
      mcpServerServiceToken,
      () =>
        new DefaultMcpServerService(() =>
          this.app.container.has(databaseManagerToken)
            ? this.app.container.resolve(databaseManagerToken)
            : undefined,
        ),
    );
  }

  public override async boot(): Promise<void> {
    if (!this.app.container.has(authorizationToken)) return;
    const authz = this.app.container.resolve(authorizationToken);
    authz.ui.sections.add({
      name: 'automation',
      title: { key: 'nav.automation', ns: MCP_PLUGIN_PACKAGE },
      parent: 'administration',
      extend: true,
    });
    authz.settings.add({
      id: MCP_SETTINGS_ID,
      title: { key: 'authorization.title', ns: MCP_PLUGIN_PACKAGE },
      actions: [
        {
          name: 'read',
          title: { key: 'authorization.read', ns: MCP_PLUGIN_PACKAGE },
        },
        {
          name: 'configure',
          title: { key: 'authorization.configure', ns: MCP_PLUGIN_PACKAGE },
        },
        {
          name: 'use',
          title: { key: 'authorization.use', ns: MCP_PLUGIN_PACKAGE },
        },
      ],
    });
    authz.ui.place(
      { type: 'settings', id: MCP_SETTINGS_ID },
      { section: 'automation' },
    );
  }
}
