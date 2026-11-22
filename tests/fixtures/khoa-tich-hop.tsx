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

import { Toaster } from '#components/ui/toast';

import { createToaster } from '../../client/lib/toaster';
import viVN from '../../client/locales/vi-VN';
import KhoaTichHopPage from '../../client/pages/khoa-tich-hop/index';
import '../../client/styles.css';

/**
 * A server-free browser fixture of the integration keys page (`client/pages/khoa-tich-hop/`): the real page, dialogs
 * and stylesheet over an in-memory stand-in for Better Auth's API Key client, with made-up keys only. Run `pnpm dev`
 * (or a static Vite build of this entry) and open `<Local address>/tests/fixtures/khoa-tich-hop.html`.
 *
 * - `?dark` switches to the dark theme, `?preset=default` to the other preset;
 * - `?empty` starts with no keys.
 */
const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get('preset') ?? 'compact';
document.documentElement.classList.toggle('dark', params.has('dark'));

const NAMESPACE = 'nocoedu-fixture';
const DAY = 86_400_000;
const now = Date.now();
let counter = 0;
type Stored = {
  id: string;
  name: string;
  prefix: string | null;
  start: string;
  enabled: boolean;
  createdAt: Date;
  expiresAt: Date | null;
  lastRequest: Date | null;
};
const keys: Stored[] = params.has('empty')
  ? []
  : [
      {
        id: 'k1',
        name: 'nocofin đọc học viên, gói buổi, thanh toán',
        prefix: null,
        start: 'MauAbC',
        enabled: true,
        createdAt: new Date(now - 30 * DAY),
        expiresAt: new Date(now + 335 * DAY),
        lastRequest: new Date(now - 2 * 3_600_000),
      },
      {
        id: 'k2',
        name: 'Bảng tính báo cáo tháng (thử)',
        prefix: null,
        start: 'MauXyZ',
        enabled: true,
        createdAt: new Date(now - 120 * DAY),
        expiresAt: new Date(now - 30 * DAY),
        lastRequest: null,
      },
      {
        id: 'k3',
        name: 'Tài khoản dịch vụ mẫu',
        prefix: null,
        start: 'Mau123',
        enabled: true,
        createdAt: new Date(now - 3 * DAY),
        expiresAt: null,
        lastRequest: null,
      },
    ];

/** A made-up secret: never the shape of a real key of this application. */
const secretOf = () =>
  `MauKhoaGiaLap${String(++counter).padStart(2, '0')}xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`;

const apiKey = {
  list: () => Promise.resolve({ data: { apiKeys: [...keys] }, error: null }),
  create: ({ name, expiresIn }: { name: string; expiresIn?: number }) => {
    const key = secretOf();
    keys.push({
      id: `k${keys.length + 10}`,
      name,
      prefix: null,
      start: key.slice(0, 6),
      enabled: true,
      createdAt: new Date(),
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
      lastRequest: null,
    });
    return Promise.resolve({ data: { key }, error: null });
  },
  delete: ({ keyId }: { keyId: string }) => {
    const index = keys.findIndex((key) => key.id === keyId);
    if (index < 0)
      return Promise.resolve({
        data: null,
        error: { status: 404, code: 'KEY_NOT_FOUND' },
      });
    keys.splice(index, 1);
    return Promise.resolve({ data: { success: true }, error: null });
  },
};

class FixtureServiceProvider extends ServiceProvider<ClientApplication> {
  public readonly name: string = 'nocoedu/fixture-khoa-tich-hop';

  public override register(): void {
    this.app.container.instance(toasterToken, createToaster());
    this.app.container.instance(authenticationClientToken, {
      getSession: () => Promise.resolve({ data: null }),
      apiKey,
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
  fetch: () => Promise.resolve(new Response(null, { status: 404 })),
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
  <MemoryRouter>
    <AppClientProviders app={application}>
      <NamespaceScope ns={NAMESPACE}>
        <AuthenticationProvider>
          <div className='min-h-svh bg-background py-4'>
            <KhoaTichHopPage />
          </div>
          <Toaster />
        </AuthenticationProvider>
      </NamespaceScope>
    </AppClientProviders>
  </MemoryRouter>,
);
