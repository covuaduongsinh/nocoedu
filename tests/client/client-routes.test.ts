import {
  resolveAppClientContributions,
  type AppClientRegisteredRoute,
  type AppClientRouteComponentLoader,
} from '@nocobase/app-client/plugins';
import { describe, expect, it } from 'vitest';

import applicationRoutes, {
  createApplicationRoutes,
} from '../../client/routes.ts';
import { includeNotificationTemplateRoutes } from '../../client/pages/settings/notification-routes.js';
import { defineAppRoutes } from '@nocobase/app-client/plugins';

describe('app client routes', () => {
  it('joins the settings system category across contributions without moving the log URL', () => {
    const shell = defineAppRoutes([
      {
        name: 'settings',
        path: '/settings',
        navigation: { title: 'Settings' },
        children: [
          {
            name: 'settingsSystem',
            navigation: { title: 'System' },
            children: [],
          },
        ],
      },
    ]);
    const logs = defineAppRoutes([
      {
        name: 'notificationManagement',
        parent: 'settingsSystem',
        navigation: { title: 'Notifications' },
        children: [
          {
            name: 'notificationLogs',
            path: '/notifications/logs',
            auth: 'required',
            authz: {
              resource: { type: 'page', id: 'notification.logs' },
              action: 'access',
            },
            componentLoader: () =>
              import('../../client/pages/settings/notification-templates.js'),
          },
        ],
      },
    ]);
    const routes = includeNotificationTemplateRoutes([shell, logs], true);
    const built = resolveAppClientContributions([
      {
        packageName: '@nocobase/app-template-default',
        source: 'application',
        routes,
      },
    ]);
    expect(pagePaths(built.routes)).toEqual([
      '/settings/notifications/logs',
      '/settings/notifications/templates',
      '/settings/notifications/templates/:templateId',
    ]);
    expect(built.routes[0].children[0].children).toHaveLength(1);
    const created = includeNotificationTemplateRoutes([shell], true);
    expect(
      created
        .flatMap((part) => part.routes)
        .find((route) => route.name === 'notificationManagement')?.parent,
    ).toBe('settingsSystem');
  });

  it('exposes configured invitation templates through the real application route factory', async () => {
    const built = resolveAppClientContributions([
      {
        packageName: '@nocobase/app-template-default',
        source: 'application',
        routes: createApplicationRoutes({
          notificationTemplates: { invitationConfigured: true },
        }),
      },
    ]);
    expect(pagePaths(built.routes)).toContain(
      '/settings/notifications/templates',
    );
    expect(pageAuthorizations(built.routes)).toContainEqual({
      name: 'notificationTemplates',
      authorizedAs: 'notification.templates',
    });
    for (const loader of componentLoadersIn(built.routes))
      await expect(loader()).resolves.toMatchObject({
        default: expect.any(Function),
      });
  }, 60000);

  it('reuses the notification module and preserves its logs and existing grants', () => {
    const existing = defineAppRoutes([
      {
        name: 'settings',
        path: '/settings',
        navigation: { title: 'Settings' },
        children: [
          {
            name: 'notificationManagement',
            navigation: { title: 'Notifications' },
            children: [
              {
                name: 'notificationLogs',
                path: '/notification-logs',
                auth: 'required',
                authz: {
                  resource: { type: 'page', id: 'existing.notification.logs' },
                  action: 'access',
                },
                componentLoader: () =>
                  import('../../client/pages/settings/notification-templates.js'),
              },
            ],
          },
        ],
      },
    ]);
    const once = includeNotificationTemplateRoutes([existing], false);
    expect(includeNotificationTemplateRoutes(once, true)).toBe(once);
    const built = resolveAppClientContributions([
      {
        packageName: '@nocobase/app-template-default',
        source: 'application',
        routes: once,
      },
    ]);
    expect(pagePaths(built.routes)).toEqual([
      '/settings/notification-logs',
      '/settings/notifications/templates',
      '/settings/notifications/templates/:templateId',
    ]);
    expect(pageAuthorizations(built.routes)).toEqual([
      { name: 'notificationLogs', authorizedAs: 'existing.notification.logs' },
      { name: 'notificationTemplates', authorizedAs: 'notification.templates' },
      // A template's own address keeps the list page's grant.
      { name: 'notificationTemplate', authorizedAs: 'notification.templates' },
    ]);
    expect(built.routes[0].children).toHaveLength(1);
  });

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

    // The landing page, the inbox and the integration keys page opted out of page authorization, so they are reachable
    // by every signed-in user (the keys page acts on the caller's own keys only).
    // Every NocoEdu page needs its own page grant, given by the NocoEdu permission sets; the Users and
    // Permission management pages stay behind the platform's own user and permission-set permissions.
    expect(pageAuthorizations(resolved.routes)).toEqual([
      { name: 'home', authorizedAs: null },
      // The student file and the class page open with the grant of their list.
      { name: 'edu-lop-chi-tiet', authorizedAs: 'edu.lop' },
      { name: 'edu-hocVien-chi-tiet', authorizedAs: 'edu.hocVien' },
      // A test opens with the grant of the tests page (GĐ 5).
      { name: 'edu-kiemTra-chi-tiet', authorizedAs: 'edu.kiemTra' },
      { name: 'edu-phuHuynh', authorizedAs: 'edu.phuHuynh' },
      { name: 'inbox', authorizedAs: null },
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
      ...managementPages,
      // The backup moved from the sidebar into System settings; only who holds `edu.heThong` sees its card.
      { name: 'edu-sao-luu', authorizedAs: 'edu.heThong' },
      { name: 'databaseExplorer', authorizedAs: 'database-explorer' },
    ]);
  });

  it('registers Users and Permission management once, with every page behind a permission', async () => {
    const built = resolveRoutes();
    expect(
      pagePaths(built.routes).filter((path) => path.startsWith('/settings')),
    ).toEqual(expect.arrayContaining(['/settings', '/settings/users']));
    for (const entry of pageAuthorizations(built.routes)) {
      // Only the landing page, the inbox, the integration keys page, edu-sao-luu and the settings home may skip page
      // authorization.
      if (entry.authorizedAs === null)
        expect([
          'home',
          'inbox',
          'khoa-tich-hop',
          'settingsHome',
          'edu-sao-luu',
        ]).toContain(entry.name);
    }
    for (const loader of componentLoadersIn(built.routes))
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

  it('puts the backup in System settings, where an administration page belongs', () => {
    const settings = resolveRoutes().routes.find(
      (route) => route.name === 'settings',
    );
    const system = settings?.children?.find(
      (route) => route.name === 'settingsSystem',
    );
    expect(system?.children?.map((route) => route.name)).toContain(
      'edu-sao-luu',
    );
    expect(pagePaths(resolveRoutes().routes)).toContain('/settings/sao-luu');
    expect(pagePaths(resolveRoutes().routes)).not.toContain('/sao-luu');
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

  it('keeps the inbox out of the application navigation', () => {
    // The inbox is reached from the header's inbox button, so it deliberately declares no menu entry.
    expect(
      applicationRoutes[0].routes.find((route) => route.name === 'inbox'),
    ).not.toHaveProperty('navigation');
  });
});

const managementPages = [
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
];

/** This application's own contribution, registered the way the client runtime registers it. */
function resolveRoutes() {
  return resolveAppClientContributions([
    {
      packageName: '@nocobase/app-template-default',
      routes: applicationRoutes,
      source: 'application',
    },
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
