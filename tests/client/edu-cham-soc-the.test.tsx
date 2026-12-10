import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import { CareCountCard } from '../../client/pages/edu/cham-soc-the.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D2-04b: the home page shows how many care items wait and how many are late, and links to the queue.
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'chamSoc/dem') return { data: { tong: 7, quaHan: 3 } };
  return new Response(null, { status: 404 });
});

describe('the care count card', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows the totals and a link to the queue', async () => {
    await renderWithApp(
      <AuthenticationProvider>
        <CareCountCard />
      </AuthenticationProvider>,
      {
        namespace: packageMetadata.name,
        namespaces: { [packageMetadata.name]: viVN },
        fetch: answerApi(api),
        services: (app) => {
          app.container.instance(authenticationClientToken, { getSession });
          app.container.singleton(
            authorizationClientToken,
            (resolver) =>
              new AuthorizationClient(resolver.resolve(apiClientToken)),
          );
        },
      },
    );
    expect(await screen.findByText('7 việc, 3 quá hạn.')).toBeTruthy();
    const link = await screen.findByRole('link', { name: 'Mở hàng đợi' });
    expect(link.getAttribute('href')).toBe('/cham-soc');
  });
});
