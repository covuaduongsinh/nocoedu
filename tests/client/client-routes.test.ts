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
      ]),
    );
  });

  it('keeps workflow and process pages in System settings in a fresh application', () => {
    const processPages = pagePaths(resolveRoutes().routes).filter((path) =>
      /\/(?:workflows|processes)(?:\/|$)/.test(path),
    );
    expect(processPages).toEqual([
      '/settings/workflows/definitions',
      '/settings/workflows/executions',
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
  });

  it('pins the page authorization of every signed-in page', () => {
    // A stored page grant records the page's `authz` resource id (`authorizedAs`), not its route `name`: changing an
    // id is a data change that has to migrate the grants that reference it, not a refactor — so changing this list
    // deliberately is the point. A new page that requires sign-in adds an entry here, because a page that checks
    // access is a new grant somebody has to be given.
    const resolved = resolveRoutes();

    // The landing page and the integration keys page opted out of page authorization, so they are reachable by every
    // signed-in user (the keys page acts on the caller's own keys only). Every NocoEdu page needs its own page grant.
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
      { name: 'edu-diemDanh', authorizedAs: 'edu.diemDanh' },
      { name: 'edu-nhanXet', authorizedAs: 'edu.nhanXet' },
      { name: 'edu-tuyenSinh', authorizedAs: 'edu.tuyenSinh' },
      { name: 'edu-hocVien', authorizedAs: 'edu.hocVien' },
      // "Hồ sơ 360°" in the menu opens with the grant of the student list.
      { name: 'edu-hoSo360', authorizedAs: 'edu.hocVien' },
      { name: 'edu-hocPhi', authorizedAs: 'edu.hocPhi' },
      { name: 'edu-doi-soat', authorizedAs: 'edu.hocPhi' },
      { name: 'edu-phatSach', authorizedAs: 'edu.phatSach' },
      // The knowledge system (GĐ 4): the curriculum and the matrix of what each class has learned.
      { name: 'edu-chuongTrinh', authorizedAs: 'edu.chuongTrinh' },
      { name: 'edu-kienThuc', authorizedAs: 'edu.kienThuc' },
      // The tests of a level (GĐ 5).
      { name: 'edu-kiemTra', authorizedAs: 'edu.kiemTra' },
      { name: 'edu-lop', authorizedAs: 'edu.lop' },
      { name: 'edu-coSo', authorizedAs: 'edu.coSo' },
      { name: 'edu-hoSoGv', authorizedAs: 'edu.hoSoGv' },
      { name: 'edu-sach', authorizedAs: 'edu.sach' },
      { name: 'edu-baoCao', authorizedAs: 'edu.baoCao' },
      { name: 'settingsHome', authorizedAs: null },
      { name: 'settingsUsers', authorizedAs: 'user:*' },
      { name: 'settingsUserCreate', authorizedAs: 'user:*' },
      { name: 'settingsUser', authorizedAs: 'user:*' },
      { name: 'settingsUserEdit', authorizedAs: 'user:*' },
      {
        name: 'settingsRoles',
        authorizedAs: 'settings:authorization.permission-sets',
      },
      {
        name: 'settingsRoleCreate',
        authorizedAs: 'settings:authorization.permission-sets',
      },
      {
        name: 'settingsRoleEdit',
        authorizedAs: 'settings:authorization.permission-sets',
      },
      ...[
        'settingsDefaultAccess',
        'settingsDefaultAccessCreate',
        'settingsDefaultAccessEdit',
      ].map((name) => ({
        name,
        authorizedAs: 'settings:authorization.default-access',
      })),
      // Each kind of data rule opens at its own address, guarded by its own read permission.
      {
        name: 'settingsSharingRules',
        authorizedAs: 'settings:authorization.sharing-rules',
      },
      {
        name: 'settingsRestrictionRules',
        authorizedAs: 'settings:authorization.restriction-rules',
      },
      // Reading anyone's permissions is for an unrestricted role only.
      { name: 'settingsPermissionCheck', authorizedAs: 'unrestricted' },
      { name: 'workflowDefinitions', authorizedAs: 'unrestricted' },
      { name: 'workflowExecutions', authorizedAs: 'unrestricted' },
      // The backup is in System settings; only who holds `edu.heThong` sees it.
      { name: 'edu-sao-luu', authorizedAs: 'edu.heThong' },
      { name: 'databaseExplorer', authorizedAs: 'database-explorer' },
      // Personal settings belong to whoever is signed in, so they stay out of page authorization.
      { name: 'personalSettingsHome', authorizedAs: null },
      { name: 'personalAppearance', authorizedAs: null },
    ]);
  });

  it('registers Users, Roles and permissions and database browsing in System settings', async () => {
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
      '/settings/sao-luu',
      '/settings/database-explorer',
    ]);
    for (const loader of componentLoadersIn(resolveRoutes().routes))
      await expect(loader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
  });

  it('groups the working menu into sections without moving a page', () => {
    const tree = resolveRoutes().routes;
    const section = (name: string) => tree.find((route) => route.name === name);
    const pages = (name: string) =>
      (section(name)?.children ?? []).map((route) => route.path);
    // A section has a title and children but no page of its own, so the sidebar draws it as a heading.
    for (const name of [
      'edu-nhomHangNgay',
      'edu-nhomHocVien',
      'edu-nhomHocPhiSach',
      'edu-nhomChuyenMon',
      'edu-nhomDanhMuc',
    ]) {
      expect(section(name)?.componentLoader).toBeUndefined();
      expect(section(name)?.navigation?.title).toBe(`edu.nav.${name.slice(4)}`);
    }
    expect(pages('edu-nhomHangNgay')).toEqual([
      '/diem-danh',
      '/nhan-xet',
      '/tuyen-sinh',
    ]);
    expect(pages('edu-nhomHocVien')).toEqual(['/hoc-vien', '/ho-so-360']);
    expect(pages('edu-nhomHocPhiSach')).toEqual([
      '/hoc-phi',
      '/doi-soat',
      '/phat-sach',
    ]);
    expect(pages('edu-nhomChuyenMon')).toEqual([
      '/chuong-trinh',
      '/kien-thuc',
      '/kiem-tra',
    ]);
    expect(pages('edu-nhomDanhMuc')).toEqual([
      '/lop',
      '/co-so',
      '/giao-vien',
      '/sach',
    ]);
    // Home and the reports stay at the top level; the backup is no longer in the working menu.
    expect(tree.find((route) => route.name === 'edu-baoCao')).toBeDefined();
    expect(tree.find((route) => route.name === 'edu-sao-luu')).toBeUndefined();
  });

  it('keeps the integration keys page out of the sidebar, reached from the account menu', () => {
    const route = applicationRoutes[0].routes.find(
      (candidate) => candidate.name === 'khoa-tich-hop',
    );
    expect(route).toMatchObject({
      path: '/khoa-tich-hop',
      auth: 'required',
      authz: 'skip',
      breadcrumb: { title: 'edu.khoaTichHop.title' },
    });
    expect(route).not.toHaveProperty('navigation');
  });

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
      packageName: '@nocobase/app-template-default',
      routes: applicationRoutes,
      source: 'application',
    },
    registeredPluginRoutes('@nocobase/app-plugin-users'),
    authorizationPages(),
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
                  : route.authz.resource.type === 'page'
                    ? route.authz.resource.id
                    : `${route.authz.resource.type}:${route.authz.resource.id}`,
          },
        ]
      : []),
    ...pageAuthorizations(route.children ?? []),
  ]);
}
