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
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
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
      data: [
        {
          id: 1,
          ma: 'HS00001',
          hoTen: 'Học viên Mẫu 01',
          namSinh: 2016,
          levelKey: 'tot',
          levelOrder: 1,
          lopId: 1,
          coSoId: 1,
          trangThai: 'dang_hoc',
          soBuoiConLai: 6,
        },
      ],
      meta: {
        page: 1,
        pageSize: 20,
        total: 60,
        summary: { totalAll: 60, dangHoc: 50, choXepLop: 10, other: 0 },
      },
    };
  if (path === 'hocVien/count') return { data: 60 };
  if (path === 'hocVien/findMany')
    return {
      data: [
        {
          id: 1,
          ma: 'HS00001',
          hoTen: 'Học viên Mẫu 01',
          namSinh: 2016,
          levelKey: 'tot',
          levelOrder: 1,
          lopId: 1,
          coSoId: 1,
          trangThai: 'dang_hoc',
        },
      ],
    };
  if (path === 'lop/findMany')
    return { data: [{ id: 1, ma: 'L1', ten: 'Lớp Mẫu 1', coSoId: 1 }] };
  if (path === 'coSo/findMany')
    return { data: [{ id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' }] };
  if (path === 'hocVien/lenCap') return { data: { id: 9 } };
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

describe('students page', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: false, permissions: [] };
  });

  it('lists students in Vietnamese and offers no write action without a grant', async () => {
    await render();
    expect(await screen.findByText('Học viên Mẫu 01')).toBeInTheDocument();
    expect(screen.getByText('Tốt')).toBeInTheDocument();
    expect(screen.getByText('Lớp Mẫu 1')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Thêm học viên' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lên cấp' }),
    ).not.toBeInTheDocument();
  });

  it('confirms a level-up through the business route when the person holds the action', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.hocVien' },
          actions: ['levelUp'],
        },
      ],
    };
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: /^Thao tác/u }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Lên cấp' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'hocVien/lenCap',
          json: { hocVienId: 1, denLevelKey: 'ma' },
        }),
      ),
    );
  });

  it('links each name to the student file and pages and searches on the server', async () => {
    await render();
    expect(
      await screen.findByRole('link', { name: 'Học viên Mẫu 01' }),
    ).toHaveAttribute('href', expect.stringMatching(/\/hoc-vien\/1$/));
    // 60 students at 20 a page: three pages, and the first page asks for page=1&pageSize=20.
    expect(screen.getByText('Trang 1 / 3')).toBeInTheDocument();
    const firstRead = api.mock.calls
      .map(([call]) => call)
      .find((call) => call.path === 'hocVien/bang');
    expect(firstRead?.query).toMatchObject({ page: '1', pageSize: '20' });

    await userEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() =>
      expect(
        api.mock.calls.some(
          ([call]) => call.path === 'hocVien/bang' && call.query?.page === '2',
        ),
      ).toBe(true),
    );

    await userEvent.type(screen.getByRole('searchbox'), 'Mẫu');
    // The search goes to the server (`search=` query parameter), and returns to page 1.
    await waitFor(() =>
      expect(
        api.mock.calls.some(
          ([call]) =>
            call.path === 'hocVien/bang' &&
            call.query?.search === 'Mẫu' &&
            call.query?.page === '1',
        ),
      ).toBe(true),
    );
  });

  it('offers the five statuses when adding a student', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.hocVien' },
          actions: ['manage'],
        },
      ],
    };
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Thêm học viên' }),
    );
    const status = within(await screen.findByRole('dialog')).getByLabelText(
      'Trạng thái',
    );
    expect(
      within(status)
        .getAllByRole('option')
        .map((option) => option.getAttribute('value')),
    ).toEqual(['dang_hoc', 'hoc_thu', 'cho_xep_lop', 'tam_nghi', 'da_nghi']);
    expect(status).toHaveValue('dang_hoc');
  });
});
