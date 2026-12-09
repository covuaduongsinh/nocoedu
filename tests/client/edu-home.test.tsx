import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  authorizationClientToken,
  type AuthorizationSnapshot,
} from '@nocobase/app-plugin-authorization/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EduHome from '../../client/pages/edu/home.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));
let many = false;
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'trangChu/tomTat')
    return { data: { homNay: [], chuaDiemDanh: [] } };
  if (path === 'soDu/canhBao')
    return { data: { nguong: 2, tong: 0, hocVien: [] } };
  if (path === 'hocVien/count' || path === 'lop/count') return { data: 3 };
  if (path === 'lienHe/findMany' && many)
    return {
      // The server sorts by `ngayNhac`; 150 contacts are due and one is not yet.
      data: Array.from({ length: 151 }, (_, index) => ({
        id: index + 1,
        hoTen: `Liên hệ ${String(index + 1).padStart(3, '0')}`,
        soDienThoai: '0900000000',
        trangThai: 'moi',
        ngayNhac: index < 150 ? '2000-01-01' : '2999-01-01',
      })).slice(
        Number((json as { offset?: number } | undefined)?.offset ?? 0),
        Number((json as { offset?: number } | undefined)?.offset ?? 0) +
          Number((json as { limit?: number } | undefined)?.limit ?? 100),
      ),
    };
  if (path === 'lienHe/findMany')
    return {
      data: [
        {
          id: 1,
          hoTen: 'Phụ huynh Đến Hạn',
          soDienThoai: '0900000001',
          trangThai: 'moi',
          ngayNhac: '2000-01-01',
        },
        {
          id: 2,
          hoTen: 'Phụ huynh Chưa Đến',
          soDienThoai: '0900000002',
          trangThai: 'moi',
          ngayNhac: '2999-01-01',
        },
      ],
    };
  return new Response(null, { status: 404 });
});

async function render(
  element: React.ReactElement,
  route: string,
  path: string,
) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path={path} element={element} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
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

describe('home page', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: true, permissions: [] };
    many = false;
  });

  it('lists only the open admissions contacts whose call-back day has come', async () => {
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText(/Phụ huynh Đến Hạn/u)).toBeInTheDocument();
    expect(screen.queryByText(/Phụ huynh Chưa Đến/u)).not.toBeInTheDocument();
    // Closed contacts are left out by the server: the request asks for open ones only.
    const request = api.mock.calls.find(
      ([call]) => call.path === 'lienHe/findMany',
    )?.[0];
    expect(JSON.stringify(request?.json)).toContain('dang_cham_soc');
    expect(JSON.stringify(request?.json)).not.toContain('da_chot');
  });

  it('shows every due contact when more than 100 are due (the server is read page by page)', async () => {
    many = true;
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText(/150 liên hệ/u)).toBeInTheDocument();
    expect(screen.getByText('Liên hệ 150')).toBeInTheDocument();
    expect(screen.queryByText('Liên hệ 151')).not.toBeInTheDocument();
  });

  it('leaves the card out for a role without the admissions permission', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render(<EduHome />, '/', '/');
    await waitFor(() =>
      expect(
        api.mock.calls.some(([request]) => request.path === 'trangChu/tomTat'),
      ).toBe(true),
    );
    expect(
      api.mock.calls.some(([request]) => request.path === 'lienHe/findMany'),
    ).toBe(false);
  });

  it('links the coach profiles shortcut to the page that exists', async () => {
    await render(<EduHome />, '/', '/');
    const link = await screen.findByRole('link', { name: /Hồ sơ giáo viên/u });
    // The coach profiles page lives at /giao-vien (client/routes.ts); /ho-so-gv leads nowhere.
    expect(link).toHaveAttribute('href', '/giao-vien');
  });
});
