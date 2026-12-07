import { Bot, Database } from 'lucide-react';
import {
  defineSystemSettingsRoutes,
  SYSTEM_SETTINGS_CATEGORIES,
  type AppClientRouteContribution,
} from '@nocobase/app-client/plugins';

/**
 * NocoEdu's administration pages in the System settings shell (`shell-routes.ts`): not a sidebar entry of their own,
 * but an item in the System category of System settings, shown only to a person who holds the page grant. The backup
 * and restore of the whole database used to be a sidebar item (`/sao-luu`); it moved here because an administration page
 * does not belong in the working menu (AGENTS.md, "System settings"). The server decides who may use it
 * (`edu.heThong` `backup`/`restore`, administrator only); the page grant `edu.heThong` only hides the entry from
 * everybody else.
 */
const eduSettingsRoutes: AppClientRouteContribution =
  defineSystemSettingsRoutes([
    {
      parent: SYSTEM_SETTINGS_CATEGORIES.system,
      name: 'edu-sao-luu',
      path: '/sao-luu',
      auth: 'required',
      authz: {
        resource: { type: 'page', id: 'edu.heThong' },
        action: 'access',
      },
      navigation: {
        title: 'edu.nav.saoLuu',
        description: 'edu.duLieu.description',
        icon: Database,
      },
      breadcrumb: { title: 'edu.nav.saoLuu' },
      componentLoader: () => import('../edu/sao-luu.js'),
    },
    {
      parent: SYSTEM_SETTINGS_CATEGORIES.automation,
      name: 'edu-mcp-server',
      path: '/mcp-server',
      auth: 'required',
      authz: {
        resource: { type: 'settings', id: 'mcpServer.configuration' },
        action: 'read',
      },
      navigation: {
        title: 'edu.mcpServer.navTitle',
        description: 'edu.mcpServer.navDescription',
        icon: Bot,
      },
      breadcrumb: { title: 'edu.mcpServer.navTitle' },
      componentLoader: () => import('./mcp-server.js'),
    },
  ]);

export default eduSettingsRoutes;
