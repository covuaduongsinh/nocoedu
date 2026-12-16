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
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { QuickSearchButton } from '../../client/pages/edu/tim-nhanh.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// The quick search (G3, M17). Every name and phone is made up.

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'eduCoSo/findMany')
    return { data: [{ id: 1, ma: 'CS-A', ten: 'Cơ sở Mẫu A' }] };
  if (path === 'timNhanh')
    return {
      data: {
        lienHe: [
          {
            id: 7,
            hoTen: 'Phụ huynh Sao Mai',
            coSoId: 1,
            trangThai: 'moi',
            dienThoaiCuoi: '5678',
          },
        ],
        phuHuynh: [],
        hocVien: [{ id: 3, ma: 'HS00003', hoTen: 'Bé Sao Mai', coSoId: 1 }],
        lop: [],
      },
    };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/' element={<QuickSearchButton />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/',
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

describe('quick search', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: true, permissions: [] };
  });

  it('opens with the button, waits for two characters and shows the groups with the last four digits only', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Tìm nhanh' }),
    );
    const box = await screen.findByPlaceholderText(
      'Tên, mã hoặc số điện thoại…',
    );
    expect(screen.getByText('Gõ ít nhất 2 ký tự.')).toBeInTheDocument();
    expect(api.mock.calls.some(([call]) => call.path === 'timNhanh')).toBe(
      false,
    );

    await userEvent.type(box, 'Sao');
    expect(await screen.findByText('Phụ huynh Sao Mai')).toBeInTheDocument();
    expect(screen.getByText('Bé Sao Mai')).toBeInTheDocument();
    expect(screen.getByText('SĐT …5678')).toBeInTheDocument();
    expect(await screen.findAllByText('Cơ sở Mẫu A')).toHaveLength(2);
    // The contact opens on the admissions board, the student on the file of the student.
    expect(
      screen.getByRole('link', { name: /Phụ huynh Sao Mai/u }),
    ).toHaveAttribute(
      'href',
      '/tuyen-sinh?tim=Ph%E1%BB%A5%20huynh%20Sao%20Mai',
    );
    expect(screen.getByRole('link', { name: /Bé Sao Mai/u })).toHaveAttribute(
      'href',
      '/hoc-vien/3',
    );
  });

  it('opens with Ctrl+K', async () => {
    await render();
    await screen.findByRole('button', { name: 'Tìm nhanh' });
    await userEvent.keyboard('{Control>}k{/Control}');
    expect(
      await screen.findByPlaceholderText('Tên, mã hoặc số điện thoại…'),
    ).toBeInTheDocument();
  });

  it('is left out for a person who holds none of the four lists', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        { resource: { type: 'composite', id: 'edu.viec' }, actions: ['use'] },
      ],
    };
    await render();
    await waitFor(() =>
      expect(
        api.mock.calls.some(
          ([call]) => call.path === 'authorization/permissions',
        ),
      ).toBe(true),
    );
    expect(screen.queryByRole('button', { name: 'Tìm nhanh' })).toBeNull();
  });
});
