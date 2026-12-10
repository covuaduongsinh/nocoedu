import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
  type AuthorizationSnapshot,
  authorizationClientToken,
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

import NhanXetPage from '../../client/pages/edu/nhan-xet.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

const draft = (id: number, n: number) => ({
  id,
  hocVienId: n,
  ma: `HS0000${n}`,
  hoTen: `Học viên Mẫu 0${n}`,
  lopId: 3,
  lopTen: 'Lớp Mẫu 3',
  thang: '2026-10',
  noiDung: `Nhận xét mẫu ${n}`,
});

let permissions: AuthorizationSnapshot;
let savedStatus = 'nhap';
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'nhanXet/choPhatHanh')
    return { data: { tong: 2, danhSach: [draft(1, 1), draft(2, 2)] } };
  if (path === 'nhanXet/phatHanh')
    return { data: { daDoi: [1, 2], khongDoi: [], khongThay: [] } };
  if (path === 'nhanXet/thuHoiPhatHanh')
    return { data: { daDoi: [1], khongDoi: [], khongThay: [] } };
  if (path === 'hocVien/findMany')
    return {
      data: [
        {
          id: 1,
          ma: 'HS00001',
          hoTen: 'Học viên Mẫu 01',
          trangThai: 'dang_hoc',
        },
      ],
    };
  if (path === 'hocVien/count') return { data: 1 };
  if (path === 'nhanXetThang/findMany')
    return {
      data: [
        {
          id: 1,
          hocVienId: 1,
          hlvId: 'somebody',
          noiDung: 'Nhận xét mẫu 1',
          trangThai: savedStatus,
        },
      ],
    };
  return new Response(null, { status: 404 });
});

const render = (route: string) =>
  renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/nhan-xet' element={<NhanXetPage />} />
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

const callsTo = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

describe('publishing monthly comments', () => {
  beforeEach(() => {
    api.mockClear();
    savedStatus = 'nhap';
    permissions = { unrestricted: true, permissions: [] };
  });

  it('publishes a whole class in three taps', async () => {
    await render('/nhan-xet');
    // 1: the tab.
    await userEvent.click(
      await screen.findByRole('tab', { name: 'Chờ phát hành' }),
    );
    // 2: the class.
    await userEvent.click(
      await screen.findByRole('button', { name: 'Phát hành cả lớp (2)' }),
    );
    expect(callsTo('nhanXet/phatHanh')).toHaveLength(0);
    // 3: the confirmation.
    await userEvent.click(
      await screen.findByRole('button', { name: 'Phát hành' }),
    );
    await waitFor(() => expect(callsTo('nhanXet/phatHanh')).toHaveLength(1));
    expect(callsTo('nhanXet/phatHanh')[0]?.json).toEqual({
      ids: [1, 2],
      xacNhan: true,
    });
    expect(
      await screen.findByText('Đã phát hành 2 nhận xét.'),
    ).toBeInTheDocument();
  });

  it('publishes only the ticked comments', async () => {
    await render('/nhan-xet?tab=cho-phat-hanh');
    await userEvent.click(
      await screen.findByRole('checkbox', {
        name: 'Chọn nhận xét của Học viên Mẫu 02',
      }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Phát hành mục đã chọn (1)' }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Phát hành' }),
    );
    await waitFor(() => expect(callsTo('nhanXet/phatHanh')).toHaveLength(1));
    expect(callsTo('nhanXet/phatHanh')[0]?.json).toEqual({
      ids: [2],
      xacNhan: true,
    });
  });

  it('keeps a published comment read-only until it is withdrawn', async () => {
    savedStatus = 'da_phat_hanh';
    await render('/nhan-xet');
    const box = await screen.findByDisplayValue('Nhận xét mẫu 1');
    await waitFor(() => expect(box).toBeDisabled());
    expect(
      screen.queryByRole('button', { name: 'Lưu' }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Thu hồi phát hành' }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Thu hồi phát hành' }),
    );
    await waitFor(() => expect(box).toBeEnabled());
    expect(callsTo('nhanXet/thuHoiPhatHanh')[0]?.json).toEqual({
      ids: [1],
      xacNhan: true,
    });
  });

  it('offers a coach neither the tab nor the withdrawal', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.nhanXet' },
          actions: ['view', 'write'],
        },
      ],
    };
    await render('/nhan-xet?tab=cho-phat-hanh');
    expect(
      await screen.findByDisplayValue('Nhận xét mẫu 1'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Thu hồi phát hành' }),
    ).not.toBeInTheDocument();
    expect(callsTo('nhanXet/choPhatHanh')).toHaveLength(0);
  });
});
