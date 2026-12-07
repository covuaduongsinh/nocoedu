import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
} from '@nocobase/app-plugin-authorization/client';
import tableViews from '@nocobase/app-plugin-table-views/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LopPage from '../../client/pages/edu/lop.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path.startsWith('tableViewSettings'))
    return {
      data: {
        personal: null,
        tableDefault: null,
        canCustomize: true,
        canPublish: false,
      },
    };
  if (path.startsWith('lop/bang'))
    return {
      data: [
        {
          id: 1,
          ma: 'L-01',
          ten: 'Lớp Mẫu 01',
          coSoId: 1,
          hlvId: 'u1',
          levelKey: 'tot',
          levelOrder: 1,
          trangThai: 'dang_mo',
        },
      ],
      meta: {
        page: 1,
        pageSize: 20,
        total: 60,
        summary: { totalAll: 60, dangMo: 50, daDong: 10 },
      },
    };
  if (path === 'coSo/findMany')
    return { data: [{ id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' }] };
  if (path === 'hlv/danhSach') return { data: [{ id: 'u1', name: 'HLV Mẫu' }] };
  return new Response(null, { status: 404 });
});

const listCalls = () =>
  api.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === 'lop/bang');

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/lop' element={<LopPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/lop',
      plugins: [tableViews()],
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
}

describe('classes page', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows a server-paged table whose tab numbers cover all classes, not the rows of the page', async () => {
    await render();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(await screen.findByText('Lớp Mẫu 01')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Tất cả lớp/u }),
    ).toHaveTextContent('60');
    expect(screen.getByRole('button', { name: /Đang mở/u })).toHaveTextContent(
      '50',
    );
    expect(screen.getByRole('button', { name: /Đã đóng/u })).toHaveTextContent(
      '10',
    );
    expect(listCalls()[0]?.query).toMatchObject({ pageSize: '20' });
    expect(api.mock.calls.map(([call]) => call.path)).not.toContain(
      'lop/findMany',
    );
  });

  it('asks the server for the tab that is picked', async () => {
    await render();
    await screen.findByText('Lớp Mẫu 01');
    await userEvent.click(screen.getByRole('button', { name: /Đã đóng/u }));
    await waitFor(() =>
      expect(listCalls().at(-1)?.query).toMatchObject({ tab: 'closed' }),
    );
  });
});
