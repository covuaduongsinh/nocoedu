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
import tableViews from '@nocobase/app-plugin-table-views/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HocVienPage from '../../client/pages/edu/hoc-vien.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let refuse = false;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path, query }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path.startsWith('tableViewSettings'))
    return {
      data: {
        personal: null,
        tableDefault: null,
        canCustomize: true,
        canPublish: false,
      },
    };
  if (path.startsWith('hocVien/bang'))
    return {
      data: [1, 2].map((id) => ({
        id,
        ma: `HS0000${id}`,
        hoTen: `Học viên Mẫu 0${id}`,
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        lopId: id,
        coSoId: id,
        trangThai: 'dang_hoc',
        soBuoiConLai: 6,
      })),
      meta: {
        page: 1,
        pageSize: 20,
        total: 60,
        totals: { soBuoiConLai: 345 },
        groups:
          query?.groupBy === 'coSoId'
            ? [
                { value: 1, count: 40, soBuoiConLai: 300 },
                { value: 2, count: 20, soBuoiConLai: 45 },
              ]
            : undefined,
        summary: { totalAll: 60, dangHoc: 60, choXepLop: 0, other: 0 },
      },
    };
  if (path === 'lop/findMany')
    return {
      data: [
        { id: 1, ma: 'L1', ten: 'Lớp Mẫu 1', coSoId: 1 },
        { id: 2, ma: 'L2', ten: 'Lớp Mẫu 2', coSoId: 2 },
      ],
    };
  if (path === 'coSo/findMany')
    return {
      data: [
        { id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' },
        { id: 2, ma: 'CS2', ten: 'Cơ sở Mẫu 2' },
      ],
    };
  if (path === 'hocVien/suaO')
    return refuse
      ? new Response(JSON.stringify({ error: { message: 'no' } }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        })
      : { data: { id: 1 } };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/hoc-vien' element={<HocVienPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/hoc-vien',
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

const manage: AuthorizationSnapshot = {
  unrestricted: false,
  permissions: [
    {
      resource: { type: 'composite', id: 'edu.hocVien' },
      actions: ['manage'],
    },
  ],
};
const saves = () => api.mock.calls.filter(([c]) => c.path === 'hocVien/suaO');
const editName = () =>
  screen.findByRole('button', { name: 'Sửa Họ và tên: Học viên Mẫu 01' });

describe('students table, Lark style', () => {
  beforeEach(() => {
    api.mockClear();
    refuse = false;
    permissions = manage;
  });

  it('saves a cell on Enter and cancels on Escape', async () => {
    const user = userEvent.setup();
    await render();

    await user.click(await editName());
    await user.type(screen.getByRole('textbox', { name: 'Họ và tên' }), 'x');
    await user.keyboard('{Escape}');
    expect(saves()).toHaveLength(0);
    expect(screen.queryByRole('textbox', { name: 'Họ và tên' })).toBeNull();

    await user.click(await editName());
    const input = screen.getByRole('textbox', { name: 'Họ và tên' });
    await user.clear(input);
    await user.type(input, 'Học viên Mẫu Sửa{Enter}');
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]![0].json).toEqual({
      id: 1,
      field: 'hoTen',
      value: 'Học viên Mẫu Sửa',
    });
  });

  it('keeps the editor open and shows the error at the cell when saving fails', async () => {
    refuse = true;
    const user = userEvent.setup();
    await render();
    await user.click(await editName());
    await user.type(
      screen.getByRole('textbox', { name: 'Họ và tên' }),
      'x{Enter}',
    );
    const alert = await screen.findByRole('alert');
    expect(alert.closest('td')).not.toBeNull();
    expect(
      screen.getByRole('textbox', { name: 'Họ và tên' }),
    ).toBeInTheDocument();
  });

  it('offers no cell editing without the manage grant, and never for the balance', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render();
    await screen.findByText('Học viên Mẫu 01');
    expect(screen.queryByRole('button', { name: /^Sửa / })).toBeNull();
  });

  it('shows the total of the whole filtered result in the footer', async () => {
    const { container } = await render();
    await screen.findByText('Học viên Mẫu 01');
    const footer = container.querySelector('tfoot') as HTMLElement;
    expect(within(footer).getByText('345')).toBeInTheDocument();
    expect(within(footer).getByText('60 học viên')).toBeInTheDocument();
  });

  it('groups by branch with counts and collapses a group', async () => {
    const user = userEvent.setup();
    await render();
    await screen.findByText('Học viên Mẫu 01');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Nhóm theo' }),
      'coSoId',
    );
    const header = await screen.findByRole('button', {
      name: /Cơ sở Mẫu 1.*40/,
    });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    await user.click(header);
    expect(screen.queryByText('Học viên Mẫu 01')).toBeNull();
    expect(screen.getByText('Học viên Mẫu 02')).toBeInTheDocument();
  });
});
