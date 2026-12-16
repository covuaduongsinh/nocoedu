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
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import TuyenSinhPage from '../../client/pages/edu/tuyen-sinh.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));
/** What the server counts per state: far more than one page of 25. */
const COUNTS: Record<string, number> = {
  moi: 70,
  dang_cham_soc: 45,
  da_chot: 30,
  khong_chot: 5,
};
let contacts: Record<string, unknown>[] = [];
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'lienHe/findMany') return { data: contacts };
  if (path === 'lienHe/doiTrangThai') return { data: { id: 7 } };
  if (path === 'lienHe/updateOne') return { data: {} };
  if (path === 'lienHe/createOne') return { data: { id: 8 } };
  if (path === 'tuongTac/danhSach') return { data: [] };
  if (path === 'lienHe/count') {
    const status = Object.keys(COUNTS).find((key) =>
      JSON.stringify(json).includes(`"${key}"`),
    );
    return { data: status ? COUNTS[status] : 150 };
  }
  if (path === 'coSo/findMany')
    return { data: [{ id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' }] };
  if (path === 'lienHe/donQuaHan') return { data: { daXoa: 0 } };
  if (path === 'viec/nguoiNhan')
    return {
      data: {
        giaoChoNguoiKhac: false,
        nguoi: [{ id: 'u-me', ten: 'Quản lý Mẫu', laToi: true }],
      },
    };
  if (path === 'viec/tao') return { data: { id: 3 } };
  if (path === 'lienHe/dongThoiGian')
    return {
      data: {
        tong: 2,
        dem: { tao: 0, cham_soc: 1, hoc_thu: 0, viec: 0, trang_thai: 1 },
        rows: [
          {
            khoa: 'trang_thai:1',
            loai: 'trang_thai',
            ngay: '2026-12-05',
            gio: null,
            chiTiet: {
              tu: 'moi',
              den: 'dang_cham_soc',
              lyDo: null,
              nguon: 'cham_soc',
              nguoi: 'Quản lý Mẫu',
            },
          },
          {
            khoa: 'cham_soc:1',
            loai: 'cham_soc',
            ngay: '2026-12-04',
            gio: '09:30',
            chiTiet: {
              kenh: 'goi',
              chieu: 'di',
              ketQua: 'lien_lac_duoc',
              noiDung: 'Đã hỏi lịch học.',
              henLai: null,
              nguoi: 'Quản lý Mẫu',
            },
          },
        ],
      },
    };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/tuyen-sinh' element={<TuyenSinhPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/tuyen-sinh',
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

describe('admissions page', () => {
  beforeEach(() => {
    api.mockClear();
    contacts = [];
    permissions = { unrestricted: true, permissions: [] };
  });

  it('deletes the contacts older than a year through the route the server has', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Xóa liên hệ quá một năm' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          path: 'lienHe/donQuaHan',
        }),
      ),
    );
    // The earlier address (`/lienHe/donDep`) does not exist on the server.
    expect(
      api.mock.calls.some(([request]) => request.path === 'lienHe/donDep'),
    ).toBe(false);
  });

  it('counts the board and its figures by state on the server, not from the page on the screen', async () => {
    await render();
    // 150 contacts over several pages: the figures are the server's counts, the page itself is empty here.
    // The figure of a column and the figure of the strip above say the same number.
    expect((await screen.findAllByText('70')).length).toBe(2);
    expect(screen.getAllByText('45').length).toBe(2);
    expect(screen.getAllByText('30').length).toBe(2);
    expect(screen.getByText('1. Mới tiếp nhận')).toBeInTheDocument();
    expect(screen.getByText('Chờ liên hệ')).toBeInTheDocument();
    const asked = api.mock.calls
      .map(([call]) => JSON.stringify(call.json ?? null))
      .filter((body) => body.includes('trangThai'));
    for (const status of ['moi', 'dang_cham_soc', 'da_chot', 'khong_chot'])
      expect(asked.some((body) => body.includes(`"${status}"`))).toBe(true);
  });

  it('shows how the CRM webhook is guarded without ever showing a secret', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: /Kết nối NocoCRM/u }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/EDU_CRM_WEBHOOK_TOKEN/u),
    ).toBeInTheDocument();
    expect(dialog.textContent).not.toContain('nocoedu-crm-secret');
    // The test button posted to the webhook as a signed-in user; the webhook takes the secret only.
    expect(
      within(dialog).queryByRole('button', { name: /Bắn thử/u }),
    ).not.toBeInTheDocument();
  });

  it('closes a contact only with a reason, and putting it off sets a day without closing it', async () => {
    contacts = [
      {
        id: 7,
        hoTen: 'Phụ huynh Mẫu',
        soDienThoai: '0900000007',
        coSoId: 1,
        trangThai: 'dang_cham_soc',
      },
    ];
    const user = userEvent.setup();
    await render();
    const sent = (path: string) =>
      api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

    await user.click(await screen.findByRole('button', { name: 'Để sau' }));
    let dialog = await screen.findByRole('dialog');
    const day = within(dialog).getByLabelText(/Ngày gọi lại/);
    await user.type(day, '2027-01-20');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(sent('lienHe/updateOne')).toHaveLength(1));
    expect(JSON.stringify(sent('lienHe/updateOne')[0]?.json)).toContain(
      '"ngayNhac":"2027-01-20"',
    );
    expect(sent('lienHe/doiTrangThai')).toHaveLength(0);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Không học' }));
    dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      within(dialog).getByLabelText(/Vì sao không học/),
      'hoc_phi',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(sent('lienHe/doiTrangThai')).toHaveLength(1));
    expect(sent('lienHe/doiTrangThai')[0]?.json).toEqual({
      id: 7,
      trangThai: 'khong_chot',
      lyDoKhongChot: 'hoc_phi',
    });
  });

  it('stamps the day on a contact added by hand, because the column is NOT NULL', async () => {
    const user = userEvent.setup();
    await render();
    await user.click(
      (await screen.findAllByRole('button', { name: /Thêm liên hệ/u }))[0]!,
    );
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/Tên phụ huynh/u),
      'Phụ huynh A',
    );
    await user.type(
      within(dialog).getByLabelText(/Số điện thoại/u),
      '0975811888',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(
        api.mock.calls.filter(([call]) => call.path === 'lienHe/createOne'),
      ).toHaveLength(1),
    );
    const call = api.mock.calls.find(
      ([c]) => c.path === 'lienHe/createOne',
    )![0];
    expect(JSON.stringify(call.json)).toMatch(/"ngayTao":"\d{4}-\d{2}-\d{2}"/u);
  });

  it('makes a task about a contact from its card, and links to the tasks of that contact', async () => {
    contacts = [
      {
        id: 7,
        hoTen: 'Phụ huynh Mẫu',
        soDienThoai: '0900000007',
        coSoId: 1,
        trangThai: 'moi',
      },
    ];
    const user = userEvent.setup();
    await render();
    expect(
      await screen.findByRole('link', { name: 'Xem việc' }),
    ).toHaveAttribute('href', '/viec?lienHeId=7&loc=tat_ca');

    await user.click(screen.getByRole('button', { name: 'Tạo việc' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText('Nội dung'),
      'Gọi lại hẹn học thử',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(
        api.mock.calls.filter(([call]) => call.path === 'viec/tao'),
      ).toHaveLength(1),
    );
    expect(
      api.mock.calls.find(([call]) => call.path === 'viec/tao')![0].json,
    ).toEqual({
      noiDung: 'Gọi lại hẹn học thử',
      nguoiDuocGiaoId: 'u-me',
      hanXuLy: null,
      lienHeId: 7,
    });
  });

  it('offers no task button to who does not hold the to-do list', async () => {
    contacts = [
      {
        id: 7,
        hoTen: 'Phụ huynh Mẫu',
        soDienThoai: '0900000007',
        coSoId: 1,
        trangThai: 'moi',
      },
    ];
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.tuyenSinh' },
          actions: ['view', 'manage'],
        },
      ],
    };
    await render();
    // The card is there (its "Để sau" button needs the admissions): only the to-do list is missing.
    expect(
      await screen.findByRole('button', { name: 'Để sau' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tạo việc' })).toBeNull();
  });

  it('opens the timeline of a contact and filters it by kind on the server', async () => {
    contacts = [
      {
        id: 7,
        hoTen: 'Phụ huynh Mẫu',
        soDienThoai: '0900000007',
        coSoId: 1,
        trangThai: 'dang_cham_soc',
      },
    ];
    const user = userEvent.setup();
    await render();
    await user.click(
      await screen.findByRole('button', { name: 'Dòng thời gian' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText('Đã hỏi lịch học.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Mới → Đang chăm sóc/u),
    ).toBeInTheDocument();
    // The phone number never reaches the dialog.
    expect(within(dialog).queryByText(/0900000007/u)).toBeNull();

    await user.click(within(dialog).getByRole('tab', { name: /Chăm sóc/u }));
    await waitFor(() => {
      const sent = api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.path === 'lienHe/dongThoiGian');
      expect(sent.at(-1)?.json).toMatchObject({
        lienHeId: 7,
        loai: 'cham_soc',
      });
    });
  });
});
