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
import { FreezeSection } from '../../client/pages/edu/bao-luu.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// L4-1: the screen shows the freezes and the preview of the server, and sends the dates and the reason; the figures are
// the server's.
const getSession = vi.fn(async () => ({ data: null }));
const list = {
  tong: 1,
  rows: [
    {
      id: 3,
      hocVienId: 1,
      coSoId: 1,
      lopCuId: 5,
      ngayBatDau: '2027-02-01',
      hanCuoi: '2027-04-01',
      soBuoiDongBang: 15,
      soBuoiMat: null,
      trangThai: 'dang_bao_luu',
      quaHan: false,
    },
  ],
};
const preview = {
  soNgay: 59,
  soBuoiConLai: 10,
  soBuoiCho: 5,
  soBuoiDongBang: 15,
  ngayThuGanNhat: '2027-01-10',
  toiDaNgay: 181,
  daDungNgay: 0,
  conLaiNgay: 181,
  conNo: 750_000,
  vanDe: null,
};
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'baoLuu/danhSach') return { data: list };
  if (path === 'baoLuu/hocLai') return { data: { id: 3 } };
  if (path === 'baoLuu/xemTruocDong')
    return {
      data: { soBuoiTruBu: 2, soBuoiConLai: 10, soBuoiSauKhiTru: 8 },
    };
  if (path === 'lop/findMany')
    return {
      data: [
        { id: 5, ten: 'Lớp cũ', coSoId: 1, trangThai: 'dang_mo' },
        { id: 6, ten: 'Lớp cùng cơ sở', coSoId: 1, trangThai: 'dang_mo' },
        { id: 7, ten: 'Lớp đã đóng', coSoId: 1, trangThai: 'da_dong' },
        { id: 8, ten: 'Lớp cơ sở khác', coSoId: 2, trangThai: 'dang_mo' },
      ],
    };
  if (path === 'baoLuu/xemTruoc') return { data: preview };
  if (path === 'baoLuu/tao') return { data: { id: 4, soBuoiDongBang: 15 } };
  if (path === 'nghiHan/xemTruoc')
    return {
      data: {
        trangThai: 'dang_hoc',
        soBuoiConLai: 10,
        soBuoiCho: 5,
        soBuoiMat: 15,
        soBuoiTruBu: 2,
        conNo: 750_000,
        coTheBaoLuu: true,
      },
    };
  if (path === 'nghiHan/xacNhan') return { data: { hocVienId: 1 } };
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

describe('the freezes of the sessions', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('lists the freezes, shows the preview with the frozen sessions and the debt, and sends the dates and the reason', async () => {
    await render(
      <FreezeSection studentId='1' reloadKey={0} onChanged={() => undefined} />,
    );
    expect(await screen.findByText('2027-02-01 → 2027-04-01')).toBeTruthy();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Bảo lưu học viên' }),
    );
    await userEvent.type(
      await screen.findByLabelText('Hạn cuối'),
      '2027-04-01',
    );
    expect(
      await screen.findByText(
        /Số buổi đóng băng: 15 \(còn lại 10, chờ cộng 5\)/,
      ),
    ).toBeTruthy();
    expect(await screen.findByText(/Còn nợ/)).toBeTruthy();
    const submit = await screen.findAllByRole('button', {
      name: 'Bảo lưu học viên',
    });
    await userEvent.click(submit[submit.length - 1]!);
    await waitFor(() => expect(callsTo('baoLuu/tao')).toHaveLength(1));
    expect(callsTo('baoLuu/tao')[0]!.json).toMatchObject({
      hocVienId: 1,
      hanCuoi: '2027-04-01',
      lyDo: 'hoc_phi',
    });
  });

  it('stopping for good shows what is lost and the debt, offers two choices, and sends the reason without any amount', async () => {
    await render(
      <FreezeSection studentId='1' reloadKey={0} onChanged={() => undefined} />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nghỉ hẳn' }),
    );
    expect(
      await screen.findByText(/Số buổi sẽ mất nếu không bảo lưu: 15/),
    ).toBeTruthy();
    expect(await screen.findByText('Không hoàn tiền.')).toBeTruthy();
    expect(await screen.findByText(/trừ bù 2 buổi/)).toBeTruthy();
    expect(await screen.findByText(/Còn nợ/)).toBeTruthy();
    const submit = await screen.findAllByRole('button', { name: 'Xác nhận' });
    await userEvent.click(submit[submit.length - 1]!);
    await waitFor(() => expect(callsTo('nghiHan/xacNhan')).toHaveLength(1));
    const sent = callsTo('nghiHan/xacNhan')[0]!.json as Record<string, unknown>;
    expect(sent).toMatchObject({
      hocVienId: 1,
      lua: 'khong_hoan',
      lyDo: 'hoc_phi',
    });
    expect(sent).not.toHaveProperty('soTien');
  });

  it('resuming offers the open classes of the same branch by name and sends the one picked', async () => {
    await render(
      <FreezeSection studentId='1' reloadKey={0} onChanged={() => undefined} />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Cho học lại' }),
    );
    const picker = await screen.findByLabelText(/Chuyển sang lớp khác/);
    await screen.findByRole('option', { name: 'Lớp cùng cơ sở' });
    for (const name of ['Lớp cũ', 'Lớp đã đóng', 'Lớp cơ sở khác'])
      expect(screen.queryByRole('option', { name })).toBeNull();
    await userEvent.selectOptions(picker, '6');
    // The sessions attended during the freeze are on screen before the confirmation.
    expect(
      await screen.findByText(/trừ bù 2 buổi.*còn lại 10 → 8/),
    ).toBeTruthy();
    expect(callsTo('baoLuu/xemTruocDong')[0]!.json).toEqual({ id: 3 });
    const submit = await screen.findAllByRole('button', {
      name: 'Cho học lại',
    });
    await userEvent.click(submit[submit.length - 1]!);
    await waitFor(() => expect(callsTo('baoLuu/hocLai')).toHaveLength(1));
    expect(callsTo('baoLuu/hocLai')[0]!.json).toEqual({ id: 3, lopMoiId: 6 });
  });
});

describe('an overdue freeze of a student who has come back', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('can be closed from the list', async () => {
    const row = list.rows[0]!;
    Object.assign(row, { quaHan: true, coTheDong: true });
    try {
      await render(
        <FreezeSection
          studentId='1'
          reloadKey={0}
          onChanged={() => undefined}
        />,
      );
      await userEvent.click(
        await screen.findByRole('button', { name: 'Đóng bảo lưu' }),
      );
      expect(
        await screen.findByText(/không làm mất buổi vì quá hạn/),
      ).toBeTruthy();
      expect(await screen.findByText(/trừ bù 2 buổi/)).toBeTruthy();
      const submit = await screen.findAllByRole('button', {
        name: 'Đóng bảo lưu',
      });
      await userEvent.click(submit[submit.length - 1]!);
      await waitFor(() => expect(callsTo('baoLuu/hocLai')).toHaveLength(1));
      expect(callsTo('baoLuu/hocLai')[0]!.json).toEqual({ id: 3 });
    } finally {
      Object.assign(row, { quaHan: false, coTheDong: false });
    }
  });
});
