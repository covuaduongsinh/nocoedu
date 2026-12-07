import type { AppPluginApplication } from '@nocobase/app-server/plugins';
import type { AppRouteContribution } from '@nocobase/app-server/router';

import { mcpRoutes } from './mcp.js';

const routes: readonly AppRouteContribution<AppPluginApplication>[] = [
  mcpRoutes,
];

export default routes;
