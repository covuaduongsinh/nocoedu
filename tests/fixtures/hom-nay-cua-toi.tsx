import {
  AppClientProviders,
  ClientApplication,
  apiClientToken,
  createAppClientConfig,
  defineAppClientRenderConfig,
  toasterToken,
} from '@nocobase/app-client';
import { defineClientPlugins } from '@nocobase/app-client/plugins';
import {
  defineAppRuntime,
  resolveAppRuntime,
} from '@nocobase/app-client/runtime';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import { I18nProvider, NamespaceScope } from '@nocobase/i18n/client';
import { createTestI18nRuntime } from '@nocobase/i18n/testing';
import { ServiceProvider } from '@nocobase/service-provider';
import { createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import { createToaster } from '../../client/lib/toaster';
import viVN from '../../client/locales/vi-VN';
import HomNayCuaToiPage from '../../client/pages/edu/hom-nay-cua-toi';
import '../../client/styles.css';

/**
 * A server-free browser fixture of "Hôm nay của tôi" (`tests/playwright/hom-nay-cua-toi.test.ts`): the real page and
 * stylesheet, a made-up class of 12 students and an API answered here. Run `pnpm dev` and open
 * `<Local address>/tests/fixtures/hom-nay-cua-toi.html`. `?dark` switches to the dark theme, `?preset=default` to the
 * other preset.
 */
const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get('preset') ?? 'compact';
document.documentElement.classList.toggle('dark', params.has('dark'));

const NAMESPACE = 'nocoedu-fixture';
const students = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  hoTen:
    index === 0
      ? 'Học viên Mẫu Có Họ Và Tên Rất Dài Để Thử Xuống Dòng'
      : `Học viên Mẫu ${String(index + 1).padStart(2, '0')}`,
  // One child who owes lessons and one who is running out, so both tags are on screen.
  soBuoiConLai: index === 1 ? -2 : index === 2 ? 2 : 10,
}));

/** Answers the API the page uses; what it was asked is kept on `window` for the browser test to read. */
const calls: { path: string; json: unknown }[] = [];
Object.assign(window, { fixtureCalls: calls });
async function answer(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname.replace(/^.*\/api\//u, '');
  const json: unknown =
    request.method === 'POST' ? await request.json().catch(() => null) : null;
  calls.push({ path, json });
  const data = (value: unknown) => Response.json({ data: value });
  if (path === 'authorization/permissions')
    return data({ unrestricted: true, permissions: [] });
  if (path === 'homNay/cuaToi')
    return data({
      ngay: '2027-01-10',
      buoi: [
        {
          id: 5,
          lopId: 1,
          lop: 'Lớp Mẫu 1',
          levelKey: '',
          gioBatDau: '17:30',
          gioKetThuc: '19:00',
          vaiTro: 'chinh',
          trangThai: 'du_kien',
          siSo: students.length,
          chonKyNang: false,
        },
      ],
    });
  if (path === 'hocVien/findMany') return data(students);
  if (path === 'hocThu/theoBuoi') return data({ hocVien: [] });
  if (path === 'diemDanh/findMany') return data([]);
  if (path === 'buoiHoc/noiDung/xem') return data({ noiDung: {}, yThuc: [] });
  if (path === 'chamCong/cuaToi')
    return data({
      truocKyLuong: false,
      rows: [
        {
          soBuoiChinh: 7,
          soBuoiTroGiang: 2,
          chinhTayChinh: 0,
          chinhTayTroGiang: 0,
        },
      ],
    });
  if (path === 'buoiHoc/luuTron')
    return data({
      buoiHocId: 5,
      danhSach: students.map((s) => ({
        hocVienId: s.id,
        soBuoiConLai: s.soBuoiConLai - 1,
      })),
    });
  return new Response(null, { status: 404 });
}

class FixtureServiceProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'nocoedu/fixture-hom-nay-cua-toi';

  public override register(): void {
    this.app.container.instance(toasterToken, createToaster());
    this.app.container.instance(authenticationClientToken, {
      getSession: () => Promise.resolve({ data: null }),
    } as never);
    this.app.container.singleton(
      authorizationClientToken,
      (resolver) => new AuthorizationClient(resolver.resolve(apiClientToken)),
    );
  }
}

const apiRoot = `${location.origin}/fixture/api`;
const rawConfig = { app: { basePath: '/' }, api: { baseURL: apiRoot } };
const i18n = await createTestI18nRuntime({
  locale: 'vi-VN',
  namespaces: { [NAMESPACE]: viVN },
});
const runtime = await resolveAppRuntime(
  defineAppRuntime({
    packageName: NAMESPACE,
    createAppConfig: createAppClientConfig,
    serviceProviders: [FixtureServiceProvider],
    plugins: defineClientPlugins([]),
  }),
  { rawConfig, rawPublicConfig: {}, i18n },
);
const application = new ClientApplication({
  runtime,
  fetch: (input, init) =>
    answer(
      input instanceof Request
        ? new Request(input, init)
        : new Request(new URL(String(input), apiRoot), init),
    ),
  createRenderConfig: () =>
    defineAppClientRenderConfig({
      basename: runtime.basename,
      reactProviders: [
        ({ children }: { children?: ReactNode }) =>
          createElement(I18nProvider, { runtime: i18n }, children),
        ...runtime.reactProviders.map((provider) => provider.component),
      ],
      routes: null,
    }),
});
runtime.app = application;
await application.start();

createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={['/hom-nay']}>
    <AppClientProviders app={application}>
      <NamespaceScope ns={NAMESPACE}>
        <AuthenticationProvider>
          <HomNayCuaToiPage />
        </AuthenticationProvider>
      </NamespaceScope>
    </AppClientProviders>
  </MemoryRouter>,
);
