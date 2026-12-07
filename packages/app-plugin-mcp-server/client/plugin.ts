import {
  defineClientPlugin,
  type AppClientPluginFactory,
} from '@nocobase/app-client/plugins';

import locales from './locales/index.js';

export type McpServerClientOptions = Record<string, never>;

const mcpServer: AppClientPluginFactory<McpServerClientOptions> =
  defineClientPlugin({
    packageName: '@nocobase/app-plugin-mcp-server',
    locales,
  });

export default mcpServer;
