import type { AppPluginProviderConstructor } from '@nocobase/app-server/plugins';

import { McpServerProvider } from './mcp-server.js';

export const serviceProviders: readonly AppPluginProviderConstructor[] = [
  McpServerProvider,
];

export default serviceProviders;
