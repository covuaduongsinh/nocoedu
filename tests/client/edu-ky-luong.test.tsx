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
import { PayPeriodSection } from '../../client/pages/edu/ky-luong.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// L5-2: the screen shows the figures of the server, closes a month on request and pays a coach from a chosen fund.
const getSession = vi.fn(async () => ({ data: null }));
const period = {
  daKhoa: false,
  khoaLuc: null,
  batDauTu: '2000-01',
  rows: [{ userId: 'u1', ten: 'HLV An', thuong: 20_000, tong: 170_000 }],
  tong: 170_000,
  bacDangDung: [{ tuHocVien: 1, tienMotBuoi: 20_000 }],
  daChi: [],
};
const clean = {
  chuaHetThang: false,
  chuaDiemDanh: [] as unknown[],
  thieuHlv: [],
  thieuHoSo: [],
  thieuMucTroGiang: [],
  khongAiDen: [],
  mucBangKhong: [],
};
let check = clean;
let closed = false;
/** null: the administrator (every permission); else the permissions held. */
let granted: null | { resource: unknown; actions: string[] }[] = null;
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return {
      data: { unrestricted: granted === null, permissions: granted ?? [] },
    };
  if (path === 'kyLuong/xem')
    return { data: closed ? { ...period, daKhoa: true } : period };
  if (path === 'kyLuong/maQr/danhSach') return { data: { userIds: ['u1'] } };
  if (path === 'kyLuong/maQr')
    return {
      data: {
        soTien: 170_000,
        truUng: 0,
        noiDungCk: 'LUONG HLV AN 012027',
        maNganHang: '970436',
        soTaiKhoanCuoi: '•••• 7890',
        tenChuTaiKhoan: 'HLV MAU MOT',
        url: 'https://img.vietqr.io/image/970436-01234567890-compact2.png?amount=170000',
      },
    };
  if (path === 'soQuy/quy/danhSach')
    return { data: { quy: [{ id: 4, ten: 'Quỹ Mẫu', soDu: 1_000_000 }] } };
  if (path === 'kyLuong/chi')
    return { data: { id: 9, soChungTu: 'PC-000009', soTien: 170_000 } };
  if (path === 'kyLuong/khoa') return { data: { id: 1 } };
  if (path === 'kyLuong/kiemTra') return { data: check };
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

describe('the pay period of the coaches', () => {
  beforeEach(() => {
    api.mockClear();
    check = clean;
    closed = false;
    granted = null;
  });

  it('lists the session that was not taken and keeps the close button off', async () => {
    check = {
      ...clean,
      chuaDiemDanh: [
        { id: 7, lop: 'Lớp Mã', ngay: '2027-01-12', gioBatDau: '17:30' },
      ],
    };
    await render(<PayPeriodSection />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Khóa kỳ' }),
    );
    const link = await screen.findByRole('link', { name: /Lớp Mã/u });
    expect(link.getAttribute('href')).toContain('/diem-danh?buoi=7');
    const submit = await screen.findAllByRole('button', { name: 'Khóa kỳ' });
    expect(submit[submit.length - 1]!.hasAttribute('disabled')).toBe(true);
  });

  it('shows the bonus of the server and closes the month after a confirmation', async () => {
    await render(<PayPeriodSection />);
    expect(await screen.findByText('HLV An')).toBeTruthy();
    expect(screen.getByText('Kỳ đang mở')).toBeTruthy();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Khóa kỳ' }),
    );
    const submit = await screen.findAllByRole('button', { name: 'Khóa kỳ' });
    await userEvent.click(submit[submit.length - 1]!);
    await waitFor(() =>
      expect(callsTo('kyLuong/khoa').length).toBeGreaterThan(0),
    );
  });

  // E-09 PR2: the salary QR, for the administrator only.
  it('shows the administrator the QR of an unpaid line and pays it on "Đã chuyển"', async () => {
    closed = true;
    await render(<PayPeriodSection />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Mã QR chuyển lương' }),
    );
    const image = (await screen.findByRole('img', {
      name: 'Mã VietQR chuyển lương',
    })) as HTMLImageElement;
    expect(image.src).toContain('img.vietqr.io');
    expect(screen.getByText('LUONG HLV AN 012027')).toBeTruthy();
    expect(screen.getByText(/•••• 7890/u)).toBeTruthy();
    expect(callsTo('kyLuong/maQr')[0]?.json).toMatchObject({
      userId: 'u1',
    });
    await userEvent.selectOptions(screen.getByLabelText(/^Quỹ chi/u), '4');
    await userEvent.click(screen.getByRole('button', { name: 'Đã chuyển' }));
    await waitFor(() =>
      expect(callsTo('kyLuong/chi')[0]?.json).toMatchObject({
        userId: 'u1',
        quyId: 4,
      }),
    );
  });

  it('offers the accountant the ordinary pay button only, and asks nothing about accounts', async () => {
    closed = true;
    granted = [
      {
        resource: { type: 'composite', id: 'edu.luong' },
        actions: ['view'],
      },
      {
        resource: { type: 'composite', id: 'edu.soQuy' },
        actions: ['view', 'manage'],
      },
    ];
    await render(<PayPeriodSection />);
    expect(
      await screen.findByRole('button', { name: 'Chi lương' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Mã QR chuyển lương' }),
    ).toBeNull();
    expect(callsTo('kyLuong/maQr/danhSach')).toHaveLength(0);
    expect(callsTo('kyLuong/maQr')).toHaveLength(0);
  });
});
