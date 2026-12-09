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
import PhuHuynhPage from '../../client/pages/edu/phu-huynh.js';
import CoSoPage from '../../client/pages/edu/co-so.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let studentStatus = 'dang_hoc';
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (path.startsWith('tableViewSettings'))
    return {
      data: {
        personal: null,
        tableDefault: null,
        canCustomize: true,
        canPublish: false,
      },
    };
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'hocVien/count' || path === 'phuHuynh/count') return { data: 1 };
  if (path === 'hocVien/findMany' || path.startsWith('hocVien/bang'))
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
          trangThai: studentStatus,
        },
      ],
    };
  if (path === 'phuHuynh/findMany')
    return {
      data: [
        {
          id: 7,
          ma: 'PH00007',
          hoTen: 'Phụ huynh Mẫu 07',
          soDienThoai: '0900000007',
          zalo: null,
        },
      ],
    };
  if (path === 'lop/findMany')
    return {
      data: [
        { id: 1, ma: 'L1', ten: 'Lớp Mẫu 1', coSoId: 1 },
        { id: 2, ma: 'L2', ten: 'Lớp Mẫu 2', coSoId: 1 },
      ],
    };
  if (path === 'coSo/findMany')
    return {
      data: [
        {
          id: 1,
          ma: 'CS1',
          ten: 'Cơ sở Mẫu 1',
          trangThai: 'hoat_dong',
          truBuoiVangCoPhep: false,
          truVangKhongPhepTuNgay: '2026-12-01',
        },
      ],
    };
  if (path === 'coSo/count') return { data: 1 };
  if (
    [
      'hocVien/updateOne',
      'hocVien/chuyenLop',
      'phuHuynh/updateOne',
      'coSo/updateOne',
    ].includes(path) ||
    path === 'phuHuynh/xoa'
  )
    return { data: { id: 1 } };
  return new Response(null, { status: 404 });
});

async function render(route: string) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/hoc-vien' element={<HocVienPage />} />
        <Route path='/phu-huynh' element={<PhuHuynhPage />} />
        <Route path='/co-so' element={<CoSoPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(api),
      plugins: [tableViews()],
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

const grant = (id: string) => ({
  resource: { type: 'composite' as const, id },
  actions: ['manage', 'view'],
});

describe('edit and remove', () => {
  beforeEach(() => {
    api.mockClear();
    studentStatus = 'dang_hoc';
    permissions = { unrestricted: false, permissions: [] };
  });

  it('shows no edit or remove button without the manage grant', async () => {
    await render('/hoc-vien');
    expect(await screen.findByText('Học viên Mẫu 01')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Sửa' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cho nghỉ học' }),
    ).not.toBeInTheDocument();
  });

  it('edits a student with updateOne and moves the class through chuyenLop', async () => {
    permissions = {
      unrestricted: false,
      permissions: [grant('edu.hocVien')],
    };
    await render('/hoc-vien');
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByLabelText('Họ và tên');
    await userEvent.clear(name);
    await userEvent.type(name, 'Học viên Mẫu 02');
    await userEvent.selectOptions(within(dialog).getByLabelText('Lớp'), '2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'hocVien/updateOne',
          json: expect.objectContaining({
            filter: { id: 1 },
            values: expect.objectContaining({ hoTen: 'Học viên Mẫu 02' }),
          }),
        }),
      ),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'hocVien/chuyenLop',
          json: { id: 1, lopId: 2 },
        }),
      ),
    );
  });

  it('shows and edits the day from which a branch deducts an absence without leave', async () => {
    permissions = {
      unrestricted: false,
      permissions: [grant('edu.coSo')],
    };
    await render('/co-so');
    // The list says from when the branch deducts.
    expect(await screen.findByText('Từ 01/12/2026')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
    const dialog = await screen.findByRole('dialog');
    const day = within(dialog).getByLabelText(
      'Trừ buổi vắng không phép từ ngày',
    );
    expect(day).toHaveValue('2026-12-01');
    expect(
      within(dialog).getByText(/Để trống: vắng không phép không trừ buổi/u),
    ).toBeInTheDocument();
    // Emptied: the branch stops deducting for the sessions not saved yet.
    await userEvent.clear(day);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'coSo/updateOne',
          json: expect.objectContaining({
            filter: { id: 1 },
            values: expect.objectContaining({ truVangKhongPhepTuNgay: null }),
          }),
        }),
      ),
    );
  });

  it('keeps showing an old status outside the list instead of replacing it', async () => {
    permissions = {
      unrestricted: false,
      permissions: [grant('edu.hocVien')],
    };
    studentStatus = 'gia_tri_cu';
    await render('/hoc-vien');
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
    const status = within(await screen.findByRole('dialog')).getByLabelText(
      'Trạng thái',
    );
    expect(status).toHaveValue('gia_tri_cu');
    expect(within(status).getAllByRole('option')).toHaveLength(6);
  });

  it('"removes" a student by setting the status to left, never by deleting', async () => {
    permissions = {
      unrestricted: false,
      permissions: [grant('edu.hocVien')],
    };
    await render('/hoc-vien');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cho nghỉ học' }),
    );
    const dialog = await screen.findByRole('dialog');
    // The reason is asked for: the stop is saved with it, through the status route.
    await userEvent.selectOptions(
      within(dialog).getByLabelText('Lý do'),
      'hoc_phi',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cho nghỉ học' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'hocVien/doiTrangThai',
          json: { id: 1, trangThai: 'da_nghi', lyDo: 'hoc_phi' },
        }),
      ),
    );
    expect(
      api.mock.calls.some(([call]) => call.path === 'hocVien/deleteOne'),
    ).toBe(false);
  });

  it('edits a parent with the phone number in its stored form and deletes through the guarded route', async () => {
    permissions = {
      unrestricted: false,
      permissions: [grant('edu.phuHuynh')],
    };
    await render('/phu-huynh');
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
    const dialog = await screen.findByRole('dialog');
    const phone = within(dialog).getByLabelText('Số điện thoại');
    await userEvent.clear(phone);
    await userEvent.type(phone, '+84 90 000 0008');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          path: 'phuHuynh/updateOne',
          json: expect.objectContaining({
            values: expect.objectContaining({ soDienThoai: '0900000008' }),
          }),
        }),
      ),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Xóa phụ huynh' }),
    );
    const confirm = await screen.findByRole('dialog');
    await userEvent.click(
      within(confirm).getByRole('button', { name: 'Xóa phụ huynh' }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({ path: 'phuHuynh/xoa', json: { id: 7 } }),
      ),
    );
  });
});
