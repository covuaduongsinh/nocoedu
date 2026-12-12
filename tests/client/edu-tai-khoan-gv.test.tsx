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
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import HoSoGvPage from '../../client/pages/edu/ho-so-gv.js';
import { PayeeAccountDialog } from '../../client/pages/edu/ho-so-gv-tai-khoan.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// E-09 PR1: the payee account of a coach shows masked, is typed in full to change it, and is forgotten in two steps.
// The rules (who may, the form of each field) stay on the server. Names and numbers are made up.
const getSession = vi.fn(async () => ({ data: null }));
let unrestricted = true;
let kept = true;
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted, permissions: [] } };
  if (path === 'hoSoGv/taiKhoan/xem')
    return {
      data: {
        userId: 'u1',
        taiKhoan: kept
          ? {
              id: 3,
              userId: 'u1',
              maNganHang: '970436',
              soTaiKhoanCuoi: '•••• 7890',
              tenChuTaiKhoan: 'HLV MAU MOT',
              ghiLuc: '2027-01-05T01:00:00.000Z',
            }
          : null,
      },
    };
  if (path === 'hoSoGv/taiKhoan/luu') return { data: { userId: 'u1' } };
  if (path === 'hoSoGv/taiKhoan/xoa')
    return { data: { userId: 'u1', daXoa: true } };
  if (path === 'hoSoGv/findMany')
    return {
      data: [
        {
          id: 1,
          userId: 'u1',
          tenVietTat: 'HLV Mẫu Một',
          tinhTrang: 'dang_lam',
          thuLaoMotBuoi: 200000,
        },
      ],
    };
  if (path === 'hoSoGv/count') return { data: 1 };
  if (path === 'hlv/danhSach') return { data: [{ id: 'u1', name: 'HLV A' }] };
  return new Response(null, { status: 404 });
});
const callsTo = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

async function render(element: React.ReactElement): Promise<void> {
  await renderWithApp(
    <AuthenticationProvider>{element}</AuthenticationProvider>,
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
}

describe('the payee account of a coach', () => {
  beforeEach(() => {
    api.mockClear();
    unrestricted = true;
    kept = true;
  });

  it('shows the bank, the last four digits and the holder, and saves a new account as typed', async () => {
    await render(
      <PayeeAccountDialog
        userId='u1'
        name='HLV Mẫu Một'
        onClose={() => undefined}
      />,
    );
    expect(await screen.findByText('•••• 7890')).toBeTruthy();
    expect(screen.getByText('970436')).toBeTruthy();
    expect(screen.getByText('HLV MAU MOT')).toBeTruthy();

    await userEvent.type(screen.getByLabelText(/^Mã ngân hàng/u), '970418');
    await userEvent.type(screen.getByLabelText(/^Số tài khoản/u), '0123 456');
    await userEvent.type(
      screen.getByLabelText(/^Tên chủ tài khoản/u),
      'Đặng Thị Mẫu',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    // The screen sends what was typed; the server normalises and checks it.
    await waitFor(() =>
      expect(callsTo('hoSoGv/taiKhoan/luu')[0]?.json).toEqual({
        userId: 'u1',
        maNganHang: '970418',
        soTaiKhoan: '0123 456',
        tenChuTaiKhoan: 'Đặng Thị Mẫu',
      }),
    );
  });

  it('forgets the account only after a second click', async () => {
    await render(
      <PayeeAccountDialog
        userId='u1'
        name='HLV Mẫu Một'
        onClose={() => undefined}
      />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Xóa tài khoản' }),
    );
    expect(callsTo('hoSoGv/taiKhoan/xoa')).toHaveLength(0);
    expect(screen.getByText('Xóa tài khoản nhận lương này?')).toBeTruthy();
    await userEvent.click(
      screen.getByRole('button', { name: 'Xóa tài khoản' }),
    );
    await waitFor(() =>
      expect(callsTo('hoSoGv/taiKhoan/xoa')[0]?.json).toEqual({
        userId: 'u1',
      }),
    );
  });

  it('says so when no account is kept', async () => {
    kept = false;
    await render(
      <PayeeAccountDialog
        userId='u1'
        name='HLV Mẫu Một'
        onClose={() => undefined}
      />,
    );
    expect(
      await screen.findByText('Chưa lưu tài khoản nhận lương.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xóa tài khoản' })).toBeNull();
  });

  it('is offered on the profiles page only with the permission to manage them', async () => {
    await render(<HoSoGvPage />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Tài khoản nhận lương' }),
    );
    expect(await screen.findByText('•••• 7890')).toBeTruthy();
  });

  it('is not offered without that permission, and nothing is asked', async () => {
    unrestricted = false;
    await render(<HoSoGvPage />);
    await screen.findByRole('button', { name: 'Mức thù lao' });
    expect(
      screen.queryByRole('button', { name: 'Tài khoản nhận lương' }),
    ).toBeNull();
    expect(callsTo('hoSoGv/taiKhoan/xem')).toHaveLength(0);
  });
});
