import databaseExplorerRoutes from './pages/settings/database-explorer/routes.js';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Grid3x3,
  Award,
  Home,
  Gift,
  Hourglass,
  Landmark,
  Tags,
  HeartHandshake,
  MessageSquareWarning,
  ListTree,
  UserPlus,
  UserCog,
  MessageSquareText,
  ScanSearch,
  Users,
  Wallet,
  Ticket,
  Sprout,
  Megaphone,
  Puzzle,
  Sun,
  ListTodo,
} from 'lucide-react';
import personalSettingsRoutes from './pages/me/routes.js';
import eduSettingsRoutes from './pages/settings/edu-routes.js';
import workflowSettingsRoutes from './pages/settings/workflows/routes.js';
import settingsShellRoutes from './pages/settings/shell-routes.js';
import {
  defineAppRoutes,
  type AppClientRouteComponentLoader,
  type AppClientRouteContribution,
  type AppClientRouteDefinition,
} from '@nocobase/app-client/plugins';

/**
 * A NocoEdu page. `authz` names the page grant (`server/edu/pages.ts`); what a person may do on it is decided by the
 * business actions of the server, so a page grant alone opens no data.
 */
function eduPage(
  id:
    | 'coSo'
    | 'lop'
    | 'hocVien'
    | 'phuHuynh'
    | 'diemDanh'
    | 'hocPhi'
    | 'nhanXet'
    | 'baoCao'
    | 'sach'
    | 'phatSach'
    | 'tuyenSinh'
    | 'hoSoGv'
    | 'chuongTrinh'
    | 'kienThuc'
    | 'kiemTra'
    | 'soQuy'
    | 'bangGia'
    | 'phanAnh'
    | 'chamSoc'
    | 'suKien'
    | 'hocThu'
    | 'marketing'
    | 'baiTapCo'
    | 'viec',
  path: string,
  icon: typeof Home,
  order: number,
  componentLoader: AppClientRouteComponentLoader,
) {
  return [
    {
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: `edu.${id}` },
        action: 'access',
      },
      componentLoader,
      name: `edu-${id}`,
      navigation: { title: `edu.nav.${id}`, icon, order },
      path,
    },
  ];
}

/**
 * A section of the sidebar: a route with a title and children but no page of its own (the shape of
 * `client/pages/settings/shell-routes.ts`). The pages inside keep their own names, paths and page grants, so grouping
 * the menu never moves a stored grant. The title is `edu.nav.<id>`.
 */
function eduGroup(
  id:
    | 'nhomHangNgay'
    | 'nhomHocVien'
    | 'nhomHocPhiSach'
    | 'nhomChuyenMon'
    | 'nhomDanhMuc',
  order: number,
  children: readonly AppClientRouteDefinition[],
): AppClientRouteDefinition {
  return {
    name: `edu-${id}`,
    navigation: { title: `edu.nav.${id}`, order },
    children: [...children],
  };
}

function eduDetailPage(
  id: 'lop' | 'hocVien' | 'kiemTra',
  path: string,
  componentLoader: AppClientRouteComponentLoader,
) {
  return [
    {
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: `edu.${id}` },
        action: 'access',
      },
      breadcrumb: { title: `edu.${id}.detail` },
      componentLoader,
      name: `edu-${id}-chi-tiet`,
      path,
    },
  ];
}

const appRoutes: AppClientRouteContribution = defineAppRoutes([
  {
    // Every signed-in user reaches the landing page. `authz: 'skip'` takes it out of page authorization entirely, so
    // no permission change can leave a user signed in with nowhere to land.
    authz: 'skip',
    auth: 'required',
    componentLoader: () => import('./pages/edu/home.js'),
    name: 'home',
    navigation: { title: 'edu.nav.home', icon: Home, order: 0 },
    path: '/',
  },
  // The sidebar is six sections (docs/plans/2026-11-17-tai-cau-truc-nocoedu.md, section 2): daily work, students,
  // tuition and books, the catalogue, and the reports. Page ids, paths and `authz` are unchanged by the grouping.
  eduGroup('nhomHangNgay', 10, [
    {
      // "Hôm nay của tôi", the phone screen of a coach (L7). It writes the same registers as the attendance page, so it
      // opens with that page's grant and needs no grant of its own.
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.diemDanh' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/hom-nay-cua-toi/index.js'),
      name: 'edu-homNayCuaToi',
      navigation: { title: 'edu.nav.homNayCuaToi', icon: Sun, order: 0 },
      path: '/hom-nay',
    },
    ...eduPage(
      'diemDanh',
      '/diem-danh',
      CalendarCheck,
      1,
      () => import('./pages/edu/diem-danh/index.js'),
    ),
    ...eduPage(
      'nhanXet',
      '/nhan-xet',
      MessageSquareText,
      2,
      () => import('./pages/edu/nhan-xet.js'),
    ),
    ...eduPage(
      'tuyenSinh',
      '/tuyen-sinh',
      UserPlus,
      3,
      () => import('./pages/edu/tuyen-sinh.js'),
    ),
    {
      // Opens with the page grant of the attendance page: whoever takes a register may see when the center is closed.
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.diemDanh' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/lich-nghi.js'),
      name: 'edu-lich-nghi',
      navigation: { title: 'edu.nav.lichNghi', icon: CalendarOff, order: 4 },
      path: '/lich-nghi',
    },
    // The care queue of today (D2-04b): who to call first, with the reason and the SLA.
    ...eduPage(
      'chamSoc',
      '/cham-soc',
      HeartHandshake,
      5,
      () => import('./pages/edu/cham-soc-hang-doi.js'),
    ),
    // The complaints of the parents (D2-07): not for the coach, whose page grants never include it.
    ...eduPage(
      'phanAnh',
      '/phan-anh',
      MessageSquareWarning,
      6,
      () => import('./pages/edu/phan-anh.js'),
    ),
    // The events with seats, the waiting list and check-in (D2-10a).
    ...eduPage(
      'suKien',
      '/su-kien',
      Ticket,
      7,
      () => import('./pages/edu/su-kien.js'),
    ),
    // The week of trial lessons (D2-02b): the coach too, for their classes.
    ...eduPage(
      'hocThu',
      '/hoc-thu',
      Sprout,
      8,
      () => import('./pages/edu/hoc-thu/tuan.js'),
    ),
    // The marketing campaigns (D2-09).
    ...eduPage(
      'marketing',
      '/marketing',
      Megaphone,
      9,
      () => import('./pages/edu/marketing.js'),
    ),
    // The club's to-do list (E-01): every member of staff, for the tasks they made or were given.
    ...eduPage(
      'viec',
      '/viec',
      ListTodo,
      10,
      () => import('./pages/edu/viec.js'),
    ),
  ]),
  eduGroup('nhomHocVien', 20, [
    ...eduPage(
      'hocVien',
      '/hoc-vien',
      Users,
      1,
      () => import('./pages/edu/hoc-vien.js'),
    ),
    {
      // Looking one student up in depth: it opens with the page grant of the student list.
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.hocVien' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/ho-so-360.js'),
      name: 'edu-hoSo360',
      navigation: { title: 'edu.nav.hoSo360', icon: ScanSearch, order: 2 },
      path: '/ho-so-360',
    },
    {
      // The waiting list (L4-3) opens with the page grant of the student list; the data is guarded by `edu.choXepLop`.
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.hocVien' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/cho-xep-lop.js'),
      name: 'edu-choXepLop',
      navigation: { title: 'edu.nav.choXepLop', icon: Hourglass, order: 3 },
      path: '/cho-xep-lop',
    },
    {
      // The gifts for reward points (V-26) open with the page grant of the student list; the data is guarded by
      // `edu.hocVien` manage.
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.hocVien' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/qua-tang.js'),
      name: 'edu-quaTang',
      navigation: { title: 'edu.nav.quaTang', icon: Gift, order: 4 },
      path: '/qua-tang',
    },
  ]),
  eduGroup('nhomHocPhiSach', 30, [
    ...eduPage(
      'hocPhi',
      '/hoc-phi',
      Wallet,
      1,
      () => import('./pages/edu/hoc-phi.js'),
    ),
    {
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.hocPhi' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/doi-soat.js'),
      name: 'edu-doi-soat',
      navigation: { title: 'edu.nav.doiSoat', icon: ClipboardCheck, order: 2 },
      path: '/doi-soat',
    },
    ...eduPage(
      'phatSach',
      '/phat-sach',
      BookMarked,
      3,
      () => import('./pages/edu/phat-sach.js'),
    ),
    // The cash book (L2-1): the funds, the ledger and the backfill of receipts.
    ...eduPage(
      'soQuy',
      '/so-quy',
      Landmark,
      4,
      () => import('./pages/edu/so-quy.js'),
    ),
  ]),
  // The knowledge system (GĐ 4): the curriculum, and what each class and student has learned of it.
  eduGroup('nhomChuyenMon', 35, [
    ...eduPage(
      'chuongTrinh',
      '/chuong-trinh',
      ListTree,
      1,
      () => import('./pages/edu/chuong-trinh/index.js'),
    ),
    ...eduPage(
      'kienThuc',
      '/kien-thuc',
      Grid3x3,
      2,
      () => import('./pages/edu/kien-thuc/index.js'),
    ),
    // The tests of a level (GĐ 5).
    ...eduPage(
      'kiemTra',
      '/kiem-tra',
      ClipboardList,
      3,
      () => import('./pages/edu/kiem-tra/index.js'),
    ),
    // The chess exercise library (D3-05b): exercises and sets tied to the skills of the curriculum.
    ...eduPage(
      'baiTapCo',
      '/bai-tap-co',
      Puzzle,
      4,
      () => import('./pages/edu/bai-tap-co/index.js'),
    ),
    {
      // The level-up certificates (D4-06). It opens with the page grant of the tests page; what it shows and does is
      // decided by `edu.chungNhan`.
      auth: 'required' as const,
      authz: {
        resource: { type: 'page' as const, id: 'edu.kiemTra' },
        action: 'access',
      },
      componentLoader: () => import('./pages/edu/chung-nhan/index.js'),
      name: 'edu-chungNhan',
      navigation: { title: 'edu.nav.chungNhan', icon: Award, order: 5 },
      path: '/chung-nhan',
    },
  ]),
  eduGroup('nhomDanhMuc', 40, [
    ...eduPage(
      'lop',
      '/lop',
      GraduationCap,
      1,
      () => import('./pages/edu/lop.js'),
    ),
    ...eduPage(
      'coSo',
      '/co-so',
      Building2,
      2,
      () => import('./pages/edu/co-so.js'),
    ),
    ...eduPage(
      'hoSoGv',
      '/giao-vien',
      UserCog,
      3,
      () => import('./pages/edu/ho-so-gv.js'),
    ),
    ...eduPage(
      'sach',
      '/sach',
      BookOpen,
      4,
      () => import('./pages/edu/sach.js'),
    ),
    // The price list of the packages (L3-1).
    ...eduPage(
      'bangGia',
      '/bang-gia',
      Tags,
      5,
      () => import('./pages/edu/bang-gia.js'),
    ),
  ]),
  ...eduPage(
    'baoCao',
    '/bao-cao',
    BarChart3,
    50,
    () => import('./pages/edu/bao-cao.js'),
  ),

  // Detail pages & secondary paths without sidebar navigation
  ...eduDetailPage(
    'lop',
    '/lop/:id',
    () => import('./pages/edu/lop-chi-tiet.js'),
  ),
  ...eduDetailPage(
    'hocVien',
    '/hoc-vien/:id',
    () => import('./pages/edu/hoc-vien-chi-tiet/index.js'),
  ),
  ...eduDetailPage(
    'kiemTra',
    '/kiem-tra/:id',
    () => import('./pages/edu/kiem-tra/chi-tiet.js'),
  ),
  {
    auth: 'required' as const,
    authz: {
      resource: { type: 'page' as const, id: 'edu.phuHuynh' },
      action: 'access',
    },
    componentLoader: () => import('./pages/edu/phu-huynh.js'),
    name: 'edu-phuHuynh',
    path: '/phu-huynh',
  },
  {
    // Each person's own API keys, reached from the account menu (`client/layouts/components/user-menu.tsx`). Every
    // signed-in user may open it: Better Auth's `/api/auth/api-key/*` acts only on the caller's own keys and refuses a
    // request made with a key, so the page needs no page grant of its own.
    authz: 'skip',
    auth: 'required',
    breadcrumb: { title: 'edu.khoaTichHop.title' },
    componentLoader: () => import('./pages/khoa-tich-hop/index.js'),
    name: 'khoa-tich-hop',
    path: '/khoa-tich-hop',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/login.js'),
    name: 'login',
    path: '/login',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/register.js'),
    name: 'register',
    path: '/register',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/forgot-password.js'),
    name: 'forgot-password',
    path: '/forgot-password',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/reset-password.js'),
    name: 'reset-password',
    path: '/reset-password',
  },
  {
    // Where a command line's sign-in sends the person to approve it (`pages/auth/device.tsx`). Optional rather than
    // required so it renders outside the shell, like the sign-in pages; the page sends a guest to sign in and back.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/device.js'),
    name: 'device',
    path: '/device',
  },
  {
    // The public registration page (D2-03b): anyone with the link, signed in or not. `authz: 'skip'` is deliberate:
    // there is no page grant for a visitor. The page is closed unless the server says it is open (`EDU_INTAKE_PUBLIC_PAGE`)
    // and the server route has its own limits; the page asks for a parent's name and phone only.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/dang-ky.js'),
    name: 'dang-ky',
    path: '/dang-ky',
  },
  {
    // The public page of the events (D2-10a): like `/dang-ky`, no page grant for a visitor, and closed unless the
    // server says it is open (`EDU_EVENT_PUBLIC_PAGE`).
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/su-kien-dang-ky.js'),
    name: 'su-kien-dang-ky',
    path: '/su-kien-dang-ky',
  },
  {
    // A student's homework by link (D3-06): no account and no page grant; the token after `#` is the key. Closed unless
    // the server has it on (`EDU_BTVN_PUBLIC_PAGE`): while off the server has no such paths and the page goes where an
    // unknown address goes.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/bt.js'),
    name: 'bt',
    path: '/bt',
  },
  {
    // The parent portal (D4-01b): no account and no page grant; the token after `#` is the key, then a session cookie.
    // Closed unless the server has it open (`EDU_PARENT_PORTAL`): while off the page goes where an unknown address goes.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/ph.js'),
    name: 'ph',
    path: '/ph',
  },
  {
    // One child in the parent portal (D4-03b): the same rules as `/ph`; the session cookie is the key.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/ph-hoc-vien.js'),
    name: 'ph-hoc-vien',
    path: '/ph/hoc-vien/:id',
  },
  {
    // The public lookup of a certificate (D4-06), where the QR printed on it leads: no account and no page grant. Closed
    // unless the server has it open (`EDU_CERT_PUBLIC_PAGE`): while off the page goes where an unknown address goes.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/xac-thuc.js'),
    name: 'xac-thuc',
    path: '/xac-thuc',
  },
]);

// The System settings shell shows only the modules a viewer may open. The Users and Authorization plugins contribute
// their modules to the same shell as Workflow management, Database Explorer, and NocoEdu's backup page
// (`./pages/settings/edu-routes.js`), and `@nocobase/app-plugin-notification` adds Messages › Notifications.
export function createApplicationRoutes(): readonly AppClientRouteContribution[] {
  return [
    appRoutes,
    settingsShellRoutes,
    personalSettingsRoutes,
    // NocoEdu keeps the Workflow management pages the template dropped in 3.0.0-beta.3 (docs/plans/2026-12-15).
    workflowSettingsRoutes,
    databaseExplorerRoutes,
    eduSettingsRoutes,
  ];
}

const routes: readonly AppClientRouteContribution[] = createApplicationRoutes();

export default routes;
