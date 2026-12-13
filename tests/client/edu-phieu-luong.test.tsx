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
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../client/locales/en-US.js';
import viVN from '../../client/locales/vi-VN.js';
import { PayPeriodSection } from '../../client/pages/edu/ky-luong.js';
import {
  moneySentence,
  sessionSentence,
  type PayExplanation,
} from '../../client/pages/edu/phieu-luong-cau.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// E-08: each pay line as a sentence on the pay-period screen, the flag when it does not add up, and the payslip.
const getSession = vi.fn(async () => ({ data: null }));

const explained: PayExplanation = {
  khop: true,
  ve: [
    { loai: 'lichLop', soBuoi: 5 },
    { loai: 'hoanHuy', soBuoi: 2 },
    { loai: 'giaoNguoiKhac', soBuoi: 1 },
    { loai: 'dayThay', soBuoi: 1 },
  ],
  soBuoiTinhCong: 3,
  tien: [
    {
      vaiTro: 'chinh',
      soBuoi: 1,
      donGia: 300_000,
      bac: 'buoi',
      thanhTien: 300_000,
    },
    {
      vaiTro: 'chinh',
      soBuoi: 2,
      donGia: 150_000,
      bac: 'hoSo',
      thanhTien: 300_000,
    },
  ],
  chinhTay: [],
  thuong: 20_000,
  khoanThem: 0,
  tong: 620_000,
};
const mismatch: PayExplanation = {
  ...explained,
  khop: false,
  ve: [],
  tien: [],
  tong: 400_000,
};

const period = {
  daKhoa: true,
  khoaLuc: '2027-02-01T00:00:00.000Z',
  batDauTu: '2000-01',
  rows: [
    {
      userId: 'u1',
      ten: 'HLV An',
      thuong: 20_000,
      tong: 620_000,
      phepTinh: explained,
    },
    {
      userId: 'u2',
      ten: 'HLV Bình',
      thuong: 0,
      tong: 400_000,
      phepTinh: mismatch,
    },
  ],
  tong: 1_020_000,
  bacDangDung: [],
  daChi: [],
};
const slip = {
  thang: '2027-01',
  daKhoa: true,
  userId: 'u1',
  ten: 'HLV An',
  soBuoiChinh: 3,
  soBuoiTroGiang: 0,
  chinhTayChinh: 0,
  chinhTayTroGiang: 0,
  phepTinh: explained,
  khoanThem: [] as { loai: string; soTien: number }[],
  tong: 620_000,
  bangChu: 'Sáu trăm hai mươi nghìn đồng',
};

/** null: the administrator (every permission); else the permissions held. */
let granted: null | { resource: unknown; actions: string[] }[] = null;
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return {
      data: { unrestricted: granted === null, permissions: granted ?? [] },
    };
  if (path === 'kyLuong/xem') return { data: period };
  if (path === 'kyLuong/maQr/danhSach') return { data: { userIds: [] } };
  if (path === 'phieuLuong/xem') return { data: slip };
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

const sentenceVi =
  '5 buổi theo lịch các lớp phụ trách − 2 buổi hoãn hoặc hủy − 1 buổi giao người khác dạy + 1 buổi dạy thay = 3 buổi tính công';
const moneyVi =
  '1 buổi dạy chính × 300.000 đ (mức riêng của buổi) + 2 buổi dạy chính × 150.000 đ (mức hồ sơ) + thưởng sĩ số 20.000 đ = 620.000 đ';

describe('the sentence of a pay line', () => {
  it('is worded from the terms in each language, leaving out nothing the server sent', () => {
    const vi = (key: string, options?: Record<string, unknown>) =>
      interpolate(pick(viVN, key), options);
    const en = (key: string, options?: Record<string, unknown>) =>
      interpolate(pick(enUS, key), options);
    expect(sessionSentence(vi, explained)).toBe(sentenceVi);
    expect(moneySentence(vi, explained)).toBe(moneyVi);
    expect(sessionSentence(en, explained)).toBe(
      '5 scheduled sessions of own classes − 2 postponed or cancelled − 1 taught by someone else + 1 taught as a substitute = 3 sessions counted',
    );
    // A line that does not add up has no sentence at all.
    expect(sessionSentence(vi, mismatch)).toBe('');
    expect(moneySentence(vi, mismatch)).toBe('');
  });
});

describe('the pay-period screen', () => {
  beforeEach(() => {
    api.mockClear();
    granted = null;
  });

  it('writes each line as a sentence and flags the one that does not add up for the administrator', async () => {
    await render(<PayPeriodSection />);
    expect(await screen.findByText(sentenceVi)).toBeTruthy();
    expect(screen.getByText(moneyVi)).toBeTruthy();
    const row = screen.getByText('HLV Bình').closest('tr') as HTMLElement;
    expect(within(row).getByText('Cần kiểm')).toBeTruthy();
    expect(within(row).queryByText(/buổi tính công/u)).toBeNull();
  });

  it('shows the accountant no flag, and still no sentence for a line that does not add up', async () => {
    granted = [
      { resource: { type: 'composite', id: 'edu.luong' }, actions: ['view'] },
    ];
    await render(<PayPeriodSection />);
    expect(await screen.findByText(sentenceVi)).toBeTruthy();
    const row = screen.getByText('HLV Bình').closest('tr') as HTMLElement;
    expect(within(row).queryByText('Cần kiểm')).toBeNull();
    expect(within(row).queryByText(/buổi tính công/u)).toBeNull();
  });

  it('opens the payslip of a coach with the total in figures and in words, ready to print', async () => {
    await render(<PayPeriodSection />);
    const row = (await screen.findByText('HLV An')).closest(
      'tr',
    ) as HTMLElement;
    await userEvent.click(
      within(row).getByRole('button', { name: 'Phiếu lương' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(
        'Phiếu lương tháng ' +
          (callsTo('kyLuong/xem')[0]!.json as { thang: string }).thang,
      ),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        within(dialog).getByText('Sáu trăm hai mươi nghìn đồng'),
      ).toBeTruthy(),
    );
    expect(within(dialog).getByText('620.000 đ')).toBeTruthy();
    expect(within(dialog).getByText(sentenceVi)).toBeTruthy();
    expect(callsTo('phieuLuong/xem')[0]?.json).toMatchObject({
      userId: 'u1',
    });
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'In phiếu' }),
    );
    expect(print).toHaveBeenCalledTimes(1);
    print.mockRestore();
  });
});

/** A key of a nested locale tree, or the key itself. */
function pick(tree: unknown, key: string): string {
  const found = key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      tree,
    );
  return typeof found === 'string' ? found : key;
}

/** The `{{name}}` interpolation of i18next, enough for these strings. */
function interpolate(
  text: string,
  options: Record<string, unknown> = {},
): string {
  return text.replace(/\{\{(\w+)\}\}/gu, (_, name: string) =>
    String(options[name] ?? ''),
  );
}
