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
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'kyLuong/xem') return { data: period };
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
});
