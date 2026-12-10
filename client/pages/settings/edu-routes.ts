import { Bell, Bot, Database, Users } from 'lucide-react';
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
      // Merging duplicate parents (D2-05): an administration of the club's data, the administrator's alone (decision 12).
      // The server decides (`edu.gopTrung` `view` / `merge`); the page grant only hides the entry from everybody else.
      parent: SYSTEM_SETTINGS_CATEGORIES.system,
      name: 'edu-gop-trung',
      path: '/gop-trung',
      auth: 'required',
      authz: {
        resource: { type: 'page', id: 'edu.gopTrung' },
        action: 'access',
      },
      navigation: {
        title: 'edu.nav.gopTrung',
        description: 'edu.gopTrung.navDescription',
        icon: Users,
      },
      breadcrumb: { title: 'edu.nav.gopTrung' },
      componentLoader: () => import('./gop-trung.js'),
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
    {
      // The reminder rules (D2-08): the administrator turns each reminder on or off and picks its days and recipients.
      // The server decides (`edu.luatNhac` `view` / `manage`); the page grant only hides the entry from everybody else.
      parent: SYSTEM_SETTINGS_CATEGORIES.automation,
      name: 'edu-nhac-viec',
      path: '/nhac-viec',
      auth: 'required',
      authz: {
        resource: { type: 'page', id: 'edu.luatNhac' },
        action: 'access',
      },
      navigation: {
        title: 'edu.nav.nhacViec',
        description: 'edu.nhacViec.navDescription',
        icon: Bell,
      },
      breadcrumb: { title: 'edu.nav.nhacViec' },
      componentLoader: () => import('./nhac-viec.js'),
    },
  ]);

export default eduSettingsRoutes;
