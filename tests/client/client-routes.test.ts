import {
  authorizationPages,
  registeredPluginRoutes,
} from '../helpers/plugin-routes.js';
import {
  resolveAppClientContributions,
  type AppClientRegisteredRoute,
  type AppClientRouteComponentLoader,
} from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import applicationRoutes from '../../client/routes.ts';
import { buildSettingsCatalog } from '../../client/routing/route-navigation.js';

describe('app client routes', () => {
  it('keeps the landing page and the authentication pages', () => {
    // The authentication plugin and this application have to agree on these paths: it sends an unknown visitor to
    // /login, sends a signed-in user who opens a guest page back to /, and mails a reset link to /reset-password,
    // while the sign-in form links to /register and /forgot-password. Only their presence is asserted, so a page the
    // application adds is not a defect. Whether these four are guest pages is not checked here either: app-client
    // refuses any route that claims one of those paths without `auth: 'guest'`.
    expect(pagePaths(resolveRoutes().routes)).toEqual(
      expect.arrayContaining([
        '/',
        '/login',
        '/register',
        '/forgot-password',
        '/reset-password',
        // The page `deviceAuthorization()`'s verificationUri names, where a CLI's sign-in is approved.
        '/device',
        // The public registration page of the intake gate (D2-03b): `auth: 'optional'`, `authz: 'skip'`, off by flag.
        '/dang-ky',
        // A student's homework by link (D3-06): `auth: 'optional'`, `authz: 'skip'`, off by flag.
        '/bt',
        // The parent portal (D4-01b): `auth: 'optional'`, `authz: 'skip'`, off by flag.
        '/ph',
        // One child in the parent portal (D4-03b): `auth: 'optional'`, `authz: 'skip'`, off by the same flag.
        '/ph/hoc-vien/:id',
        // The lookup of a certificate (D4-06): `auth: 'optional'`, `authz: 'skip'`, off by flag.
        '/xac-thuc',
      ]),
    );
  });

  it('lists only Schedules in Workflows and automation in a fresh application', () => {
    // A fresh application has no workflow engine, so it registers no Workflow management module; an application that
    // develops a process adds its own from `client/extensions/nocobase-workflow-management/`.
    const { routes } = resolveAppClientContributions([
      {
        packageName: '@nocobase/app-template-default',
        routes: applicationRoutes,
        source: 'application',
      },
      registeredPluginRoutes('@nocobase/app-plugin-scheduler'),
    ]);
    const automation = buildSettingsCatalog(routes, new Set()).find(
      (category) => category.route.name === 'systemSettings.automation',
    );
    // Schedules from the scheduler plugin, beside the pages NocoEdu keeps in this category: Workflow management (dropped
    // by the template in 3.0.0-beta.3), the MCP server and the reminder rules.
    expect(
      automation?.modules.map((module) => [
        module.route.name,
        module.target.path,
      ]),
    ).toEqual([
      ['workflowManagement', '/settings/workflows/definitions'],
      ['edu-mcp-server', '/settings/mcp-server'],
      ['edu-nhac-viec', '/settings/nhac-viec'],
      ['schedules', '/settings/automation/schedules'],
    ]);
  });

  it('loads every page component', async () => {
    const resolved = resolveRoutes();
    const loaders = componentLoadersIn(resolved.routes);
    // The tree above is filtered by loader, so an empty list would make the loop below pass without loading
    // anything at all.
    expect(loaders).not.toHaveLength(0);

    for (const componentLoader of loaders) {
      // The registered loader is already the wrapped one, so awaiting it holds every page to the contract that its
      // module default-exports a component. A page that moved or lost its default export fails here.
      await expect(componentLoader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
    }
  }, 60000);

  it('pins the page authorization of every signed-in page', () => {
    // A stored page grant records the page's `authz` resource id (`authorizedAs`), not its route `name`: changing an
    // id is a data change that has to migrate the grants that reference it, not a refactor — so changing this list
    // deliberately is the point. A new page that requires sign-in adds an entry here, because a page that checks
    // access is a new grant somebody has to be given.
    const resolved = resolveRoutes();

    // The landing page and the integration keys page opted out of page authorization, so they are reachable by every
    // signed-in user (the keys page acts on the caller's own keys only). Every NocoEdu page needs its own page grant,
    // given by the NocoEdu permission sets; Users and Permission management come from their plugins behind the
    // platform's own user and permission-set permissions.
    expect(pageAuthorizations(resolved.routes)).toEqual([
      { name: 'home', authorizedAs: null },
      // The student file and the class page open with the grant of their list.
      { name: 'edu-lop-chi-tiet', authorizedAs: 'edu.lop' },
      { name: 'edu-hocVien-chi-tiet', authorizedAs: 'edu.hocVien' },
      // A test opens with the grant of the tests page (GĐ 5).
      { name: 'edu-kiemTra-chi-tiet', authorizedAs: 'edu.kiemTra' },
      { name: 'edu-phuHuynh', authorizedAs: 'edu.phuHuynh' },
      { name: 'khoa-tich-hop', authorizedAs: null },
      // The sidebar sections, in menu order. Grouping the menu never changes the grant of a page.
      // "Hôm nay của tôi" (L7) opens with the grant of the attendance page.
      { name: 'edu-homNayCuaToi', authorizedAs: 'edu.diemDanh' },
      { name: 'edu-diemDanh', authorizedAs: 'edu.diemDanh' },
      { name: 'edu-nhanXet', authorizedAs: 'edu.nhanXet' },
      { name: 'edu-tuyenSinh', authorizedAs: 'edu.tuyenSinh' },
      { name: 'edu-lich-nghi', authorizedAs: 'edu.diemDanh' },
      // The care queue (D2-04b).
      { name: 'edu-chamSoc', authorizedAs: 'edu.chamSoc' },
      // The complaints (D2-07).
      { name: 'edu-phanAnh', authorizedAs: 'edu.phanAnh' },
      // The events (D2-10a).
      { name: 'edu-suKien', authorizedAs: 'edu.suKien' },
      // The week of trial lessons (D2-02b).
      { name: 'edu-hocThu', authorizedAs: 'edu.hocThu' },
      // The marketing campaigns (D2-09).
      { name: 'edu-marketing', authorizedAs: 'edu.marketing' },
      // The club's to-do list (E-01).
      { name: 'edu-viec', authorizedAs: 'edu.viec' },
      { name: 'edu-hocVien', authorizedAs: 'edu.hocVien' },
      // "Hồ sơ 360°" in the menu opens with the grant of the student list.
      { name: 'edu-hoSo360', authorizedAs: 'edu.hocVien' },
      // The waiting list (L4-3) opens with the grant of the student list.
      { name: 'edu-choXepLop', authorizedAs: 'edu.hocVien' },
      // The gifts for reward points (V-26).
      { name: 'edu-quaTang', authorizedAs: 'edu.hocVien' },
      { name: 'edu-hocPhi', authorizedAs: 'edu.hocPhi' },
      { name: 'edu-doi-soat', authorizedAs: 'edu.hocPhi' },
      { name: 'edu-phatSach', authorizedAs: 'edu.phatSach' },
      // The cash book (L2-1).
      { name: 'edu-soQuy', authorizedAs: 'edu.soQuy' },
      // The knowledge system (GĐ 4): the curriculum and the matrix of what each class has learned.
      { name: 'edu-chuongTrinh', authorizedAs: 'edu.chuongTrinh' },
      { name: 'edu-kienThuc', authorizedAs: 'edu.kienThuc' },
      // The tests of a level (GĐ 5).
      { name: 'edu-kiemTra', authorizedAs: 'edu.kiemTra' },
      // The chess exercise library (D3-05b).
      { name: 'edu-baiTapCo', authorizedAs: 'edu.baiTapCo' },
      // The level-up certificates (D4-06) open with the grant of the tests page.
      { name: 'edu-chungNhan', authorizedAs: 'edu.kiemTra' },
      { name: 'edu-lop', authorizedAs: 'edu.lop' },
      { name: 'edu-coSo', authorizedAs: 'edu.coSo' },
      { name: 'edu-hoSoGv', authorizedAs: 'edu.hoSoGv' },
      { name: 'edu-sach', authorizedAs: 'edu.sach' },
      // The price list (L3-1).
      { name: 'edu-bangGia', authorizedAs: 'edu.bangGia' },
      { name: 'edu-baoCao', authorizedAs: 'edu.baoCao' },
      { name: 'settingsHome', authorizedAs: null },
      { name: 'settingsUsers', authorizedAs: 'settings.users' },
      { name: 'settingsUserCreate', authorizedAs: 'resource:users' },
      { name: 'settingsUser', authorizedAs: 'settings.users' },
      { name: 'settingsUserEdit', authorizedAs: 'settings.users' },
      { name: 'settingsRoles', authorizedAs: 'settings.roles' },
      {
        name: 'settingsRoleCreate',
        authorizedAs: 'resource:authorization.roles',
      },
      { name: 'settingsRoleEdit', authorizedAs: 'settings.roles' },
      { name: 'settingsDefaultAccess', authorizedAs: 'settings.defaultAccess' },
      {
        name: 'settingsDefaultAccessCreate',
        authorizedAs: 'resource:authorization.defaultAccess',
      },
      {
        name: 'settingsDefaultAccessEdit',
        authorizedAs: 'settings.defaultAccess',
      },
      { name: 'settingsSharingRules', authorizedAs: 'settings.sharingRules' },
      {
        name: 'settingsRestrictionRules',
        authorizedAs: 'settings.restrictionRules',
      },
      { name: 'settingsPermissionCheck', authorizedAs: 'unrestricted' },
      { name: 'workflowDefinitions', authorizedAs: 'unrestricted' },
      { name: 'workflowExecutions', authorizedAs: 'unrestricted' },
      {
        name: 'edu-mcp-server',
        authorizedAs: 'settings:mcpServer.configuration',
      },
      // The reminder rules (D2-08): only who holds `edu.luatNhac` (the administrator) sees the entry.
      { name: 'edu-nhac-viec', authorizedAs: 'edu.luatNhac' },
      // The backup moved from the sidebar into System settings; only who holds `edu.heThong` sees its entry.
      { name: 'edu-sao-luu', authorizedAs: 'edu.heThong' },
      // Merging duplicate parents (D2-05): only who holds `edu.gopTrung` (the administrator) sees the entry.
      { name: 'edu-gop-trung', authorizedAs: 'edu.gopTrung' },
      { name: 'databaseExplorer', authorizedAs: 'settings.databaseExplorer' },
      // Personal settings belong to whoever is signed in, so they stay out of page authorization.
      { name: 'personalSettingsHome', authorizedAs: null },
      { name: 'personalAppearance', authorizedAs: null },
    ]);
  });

  it('registers Users, Roles and permissions, database browsing and NocoEdu backup in System settings', async () => {
    expect(
      pagePaths(resolveRoutes().routes).filter((path) =>
        path.startsWith('/settings'),
      ),
    ).toEqual([
      '/settings',
      '/settings/users',
      '/settings/users/create',
      '/settings/users/:userId',
      '/settings/users/:userId/edit',
      '/settings/roles',
      '/settings/roles/create',
      '/settings/roles/:key/edit',
      '/settings/default-access',
      '/settings/default-access/create',
      '/settings/default-access/:key/edit',
      '/settings/sharing-rules',
      '/settings/restriction-rules',
      '/settings/permission-check',
      '/settings/workflows/definitions',
      '/settings/workflows/executions',
      '/settings/mcp-server',
      '/settings/nhac-viec',
      '/settings/sao-luu',
      '/settings/gop-trung',
      '/settings/database-explorer',
    ]);
    for (const loader of componentLoadersIn(resolveRoutes().routes))
      await expect(loader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
  }, 60000);

  it('leaves the inbox page to the in-app notification plugin', () => {
    // `@nocobase/app-plugin-notification-in-app/client` registers the route `inbox` and the header button.
    expect(
      applicationRoutes[0].routes.find((route) => route.name === 'inbox'),
    ).toBeUndefined();
  });
});

/** This application's own contribution, registered the way the client runtime registers it. */
function resolveRoutes() {
  return resolveAppClientContributions([
    {
      packageName: 'nocoedu',
      routes: applicationRoutes,
      source: 'application',
    },
    registeredPluginRoutes('@nocobase/app-plugin-users'),
    ...authorizationPages(),
  ]);
}

/**
 * The paths of the pages a route tree registers. A menu group names no component, so it carries no path of its own
 * and inherits its parent's — filtering on `componentLoader` is what keeps that inherited path out of the list.
 */
function pagePaths(routes: readonly AppClientRegisteredRoute[]): string[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route.path] : []),
    ...pagePaths(route.children ?? []),
  ]);
}

/** Every page loader in a tree, at any depth. */
function componentLoadersIn(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRouteComponentLoader[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader ? [route.componentLoader] : []),
    ...componentLoadersIn(route.children ?? []),
  ]);
}

/** Page authorization comes directly from the registered tree. */
function pageAuthorizations(
  routes: readonly AppClientRegisteredRoute[],
): { name: string; authorizedAs: string | null }[] {
  return routes.flatMap((route) => [
    ...(route.componentLoader && route.auth === 'required'
      ? [
          {
            name: route.name,
            authorizedAs:
              route.authz === 'skip'
                ? null
                : route.authz === 'unrestricted'
                  ? 'unrestricted'
                  : !('resource' in route.authz)
                    ? JSON.stringify(route.authz)
                    : route.authz.resource.type === 'page'
                      ? route.authz.resource.id
                      : `${route.authz.resource.type}:${route.authz.resource.id}`,
          },
        ]
      : []),
    ...pageAuthorizations(route.children ?? []),
  ]);
}
