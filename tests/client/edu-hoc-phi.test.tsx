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

import HocPhiPage from '../../client/pages/edu/hoc-phi.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
/** Whether the server tells this person who was told (it does for who sees tuition). */
let seesTold = true;
const getSession = vi.fn(async () => ({ data: null }));
const students = [
  {
    id: 7,
    ma: 'HS7',
    hoTen: 'Học viên Mẫu 01',
    lopId: 1,
    trangThai: 'dang_hoc',
    soBuoiConLai: 3,
  },
  {
    id: 8,
    ma: 'HS8',
    hoTen: 'Học viên Mẫu 02',
    lopId: 1,
    trangThai: 'dang_hoc',
    soBuoiConLai: -2,
  },
];
const api = vi.fn(({ method, path, json, query }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'hocVien/findMany') {
    // The search text is read by the server: the answer holds the students whose name or code contains it.
    const needle = JSON.stringify(json).toLowerCase();
    // A lookup by ids (the names a page of payments needs) answers with the students of those ids.
    if (needle.includes('"path":["id"],"operator":"$eq"'))
      return { data: students };
    return {
      data: students.filter(
        (row) =>
          needle.includes(row.ma.toLowerCase()) ||
          needle.includes(row.hoTen.toLowerCase()) ||
          needle.includes('mẫu 0' + (row.id === 7 ? '1' : '2')),
      ),
    };
  }
  if (path === 'hocVien/count') return { data: 1 };
  if (path === 'hocVien/findOne') {
    const id = (json as { filter: { id: number } }).filter.id;
    return { data: students.find((row) => row.id === id) ?? null };
  }
  if (path === 'goiHoc/taoMoi') return { data: { id: 3 } };
  if (path === 'lop/findMany')
    return { data: [{ id: 1, ma: 'L1', ten: 'Lớp Mẫu 01' }] };
  if (path === 'goiHoc/findMany' || path === 'goiHoc/count')
    return { data: path.endsWith('count') ? 0 : [] };
  if (path === 'soDu/canhBao') {
    const { trang, limit, baoPhuHuynh } = json as {
      trang: number;
      limit: number;
      baoPhuHuynh?: string;
    };
    // Student 02 needs collecting and their parent was told on 18/11; nobody is "not told".
    const rows =
      baoPhuHuynh === 'chua_bao'
        ? []
        : [{ ...students[1], daBao: { id: 5, ngay: '2026-11-18' } }];
    return {
      data: {
        nguong: 2,
        tong: rows.length,
        coBaoPhuHuynh: seesTold,
        hocVien:
          trang === 1 && limit > 0
            ? seesTold
              ? rows
              : rows.map(({ daBao: _, ...row }) => row)
            : [],
      },
    };
  }
  if (path.startsWith('soDu/canThu/bang')) {
    const told = (query as Record<string, string> | undefined)?.bao;
    const rows =
      told === 'chua_bao'
        ? []
        : [
            {
              ...students[1],
              ...(seesTold ? { daBao: { id: 5, ngay: '2026-11-18' } } : {}),
            },
          ];
    return {
      data: rows,
      meta: {
        page: 1,
        pageSize: 20,
        total: rows.length,
        summary: { nguong: 2, coBaoPhuHuynh: seesTold ? 1 : 0 },
      },
    };
  }
  if (path === 'hocPhi/duBao') {
    const { soTuan } = json as { soTuan: number };
    return {
      data: {
        soTuan,
        coTien: seesTold,
        coLichNghi: false,
        quaHan: 1,
        khongCoLich: 0,
        tuan: [
          {
            tuan: '2026-12-07',
            soHocVien: 1,
            ...(seesTold ? { duKienThu: 3000000, chuaCoGia: 0 } : {}),
          },
        ],
        tong: 2,
        hocVien: [
          {
            id: 8,
            ma: 'HS8',
            hoTen: 'Học viên Mẫu 02',
            lopId: 1,
            soBuoiConLai: -2,
            choCong: 0,
            ngayHetBuoi: null,
            ...(seesTold ? { duKienThu: 3000000 } : {}),
          },
          {
            id: 7,
            ma: 'HS7',
            hoTen: 'Học viên Mẫu 01',
            lopId: 1,
            soBuoiConLai: 3,
            choCong: 0,
            ngayHetBuoi: '2026-12-15',
            ...(seesTold ? { duKienThu: 3000000 } : {}),
          },
        ],
      },
    };
  }
  if (path.startsWith('tableViewSettings'))
    return {
      data: {
        personal: null,
        tableDefault: null,
        canCustomize: true,
        canPublish: false,
      },
    };
  if (path.startsWith('thanhToan/bang'))
    return {
      data: [
        {
          id: 1,
          hocVienId: 8,
          hocVienMa: 'HS8',
          hocVienTen: 'Học viên Mẫu 02',
          soTien: 600000,
          hinhThuc: 'chuyen_khoan',
          ngay: '2026-11-02',
          thang: '2026-11',
          noiDungCk: 'HP HS8',
        },
      ],
      meta: { page: 1, pageSize: 20, total: 1 },
    };
  if (path === 'thanhToan/findMany')
    return {
      data: [
        {
          id: 1,
          hocVienId: 8,
          soTien: 600000,
          hinhThuc: 'chuyen_khoan',
          ngay: '2026-11-02',
          thang: '2026-11',
          noiDungCk: 'HP HS8',
        },
      ],
    };
  if (path === 'thanhToan/count') return { data: 1 };
  if (path === 'baoCao/xem')
    return { data: { rows: [{ doanhThu: 600000, soKhoan: 1 }] } };
  return new Response(null, { status: 404 });
});

async function render(
  element: React.ReactElement,
  route: string,
  path: string,
) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path={path} element={element} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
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

describe('tuition page', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: true, permissions: [] };
    seesTold = true;
  });

  it('shows in "Cần thu" whose parent was told and filters on it, keeping the filter in the address', async () => {
    await render(<HocPhiPage />, '/hoc-phi?tab=can-thu', '/hoc-phi');
    expect(await screen.findByText('Đã báo 18/11')).toBeInTheDocument();
    const filter = screen.getByLabelText('Báo phụ huynh');
    await userEvent.selectOptions(filter, 'chua_bao');
    // The filtered list is the server's: the page asks for it and shows what comes back.
    expect(
      await screen.findByText('Không có học viên nào khớp bộ lọc.'),
    ).toBeInTheDocument();
    const asked = new URLSearchParams(
      listCalls().at(-1)?.query as Record<string, string>,
    );
    expect(asked.get('bao')).toBe('chua_bao');
    expect(asked.get('page')).toBe('1');
    // The number on the tab stays the whole list.
    expect(screen.getByRole('tab', { name: /Cần thu/u })).toHaveTextContent(
      '1',
    );
    // The filter is still there to be changed back.
    expect(screen.getByLabelText('Báo phụ huynh')).toHaveValue('chua_bao');
  });

  it('lets who collects tuition select students of "Cần thu" for bulk notices (D1-11)', async () => {
    await render(<HocPhiPage />, '/hoc-phi?tab=can-thu', '/hoc-phi');
    expect(await screen.findByText('Học viên Mẫu 02')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Phiếu báo hàng loạt/u }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('checkbox', { name: /Chọn Học viên Mẫu 02/u }),
    );
    expect(
      await screen.findByRole('button', { name: 'Phiếu báo hàng loạt (1)' }),
    ).toBeInTheDocument();
  });

  it('gives a person without the tuition manage action no selection and no bulk button', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.thanhToan' },
          actions: ['view'],
        },
      ],
    };
    await render(<HocPhiPage />, '/hoc-phi?tab=can-thu', '/hoc-phi');
    expect(await screen.findByText('Học viên Mẫu 02')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Phiếu báo hàng loạt/u }),
    ).not.toBeInTheDocument();
  });

  it('shows no "told" column to a person the server tells nothing about it', async () => {
    seesTold = false;
    await render(<HocPhiPage />, '/hoc-phi?tab=can-thu', '/hoc-phi');
    expect(await screen.findByText('Học viên Mẫu 02')).toBeInTheDocument();
    expect(screen.queryByLabelText('Báo phụ huynh')).not.toBeInTheDocument();
    expect(screen.queryByText('Chưa báo')).not.toBeInTheDocument();
  });

  const callsTo = (path: string) =>
    api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

  const listCalls = () =>
    api.mock.calls
      .map(([call]) => call)
      .filter((call) => call.path.startsWith('soDu/canThu/bang'));

  // The cashier looks a student up on the server (25 a page), nothing is read until the person types, and the text is
  // kept in the address.
  it('finds a student by name or code on the server and shows nobody before that', async () => {
    await render(<HocPhiPage />, '/hoc-phi', '/hoc-phi');
    const search = await screen.findByPlaceholderText(
      /Nhập tên hoặc mã học viên/u,
    );
    expect(callsTo('hocVien/findMany')).toHaveLength(0);
    expect(screen.queryByText('Học viên Mẫu 01')).not.toBeInTheDocument();

    await userEvent.type(search, 'mẫu 01');
    expect(await screen.findByText('Học viên Mẫu 01')).toBeInTheDocument();
    expect(screen.queryByText('Học viên Mẫu 02')).not.toBeInTheDocument();
    expect(callsTo('hocVien/findMany')[0]?.json).toMatchObject({
      limit: 25,
      offset: 0,
    });

    await userEvent.clear(search);
    await userEvent.type(search, 'hs8');
    // A full code opens its student at once and closes the suggestions, where the name shows only in passing: wait
    // for the student that is served.
    expect(
      await screen.findByRole('heading', { name: 'Học viên Mẫu 02' }),
    ).toBeInTheDocument();
    expect(search).toHaveValue('');
    expect(screen.getAllByText('Vượt 2 buổi').length).toBeGreaterThan(0);
  });

  it('opens on the student a link names: ?search= with a full code serves that student', async () => {
    await render(<HocPhiPage />, '/hoc-phi?search=HS8', '/hoc-phi');
    expect(
      await screen.findByRole('heading', { name: 'Học viên Mẫu 02' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở hồ sơ' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\/hoc-vien\/8$/u),
    );
    // The old "Xem phiếu đối soát" button is a link to the student file now.
    expect(screen.queryByText(/phiếu đối soát/u)).not.toBeInTheDocument();
  });

  it('lists in "Cần thu" what the server lists, the same students and threshold as the home page', async () => {
    await render(<HocPhiPage />, '/hoc-phi?tab=can-thu', '/hoc-phi');
    expect(await screen.findByText('Học viên Mẫu 02')).toBeInTheDocument();
    expect(screen.queryByText('Học viên Mẫu 01')).not.toBeInTheDocument();
    // The tab carries the total of that list; the table asks the server for its own page, worst balance first.
    const asked = new URLSearchParams(
      listCalls()[0]?.query as Record<string, string>,
    );
    expect(asked.get('pageSize')).toBe('20');
    expect(asked.get('orderBy')).toMatch(/soBuoiConLai/u);
    expect(screen.getByRole('tab', { name: /Cần thu/u })).toHaveTextContent(
      '1',
    );
    expect(callsTo('soDu/canhBao')[0]?.json).toMatchObject({
      trang: 1,
      limit: 25,
    });
    // The list is not computed from every student on the client.
    expect(callsTo('hocVien/findMany')).toHaveLength(0);
    // A row leads straight to the notice of the term in use, ready to send to the parent.
    await userEvent.click(
      screen.getByRole('button', { name: /^Thao tác: Học viên Mẫu 02/u }),
    );
    expect(
      await screen.findByRole('menuitem', { name: 'Phiếu báo' }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining('/hoc-vien/8?tab=hoc-phi&phieu=hien-tai'),
    );
  });

  it('sells one of the three standard packages, 20 sessions by default, with the book money on its own line', async () => {
    await render(<HocPhiPage />, '/hoc-phi?search=HS8', '/hoc-phi');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Bán gói học mới' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    const sessions = dialog.getByLabelText(/Số buổi học/u);
    const price = dialog.getByLabelText(/Đơn giá mỗi buổi/u);
    const preset = (count: number) =>
      dialog.getByRole('button', { name: `${count} buổi` });
    const line = (testId: string) => dialog.getByTestId(testId);

    expect(preset(20)).toHaveAttribute('aria-pressed', 'true');
    expect(sessions).toHaveValue(20);
    expect(price).toHaveValue(150000);
    expect(line('sell-tuition')).toHaveTextContent('3.000.000');
    expect(line('sell-book')).toHaveTextContent('200.000');
    expect(line('sell-grand')).toHaveTextContent('3.200.000');

    await userEvent.click(preset(10));
    expect(line('sell-tuition')).toHaveTextContent('1.500.000');
    expect(line('sell-grand')).toHaveTextContent('1.700.000');

    await userEvent.click(preset(40));
    expect(line('sell-tuition')).toHaveTextContent('5.500.000');
    expect(line('sell-book')).toHaveTextContent('Miễn phí');
    expect(line('sell-grand')).toHaveTextContent('5.500.000');

    // Still editable by hand; a count that is no standard package carries no book line.
    await userEvent.clear(sessions);
    await userEvent.type(sessions, '12');
    expect(preset(40)).toHaveAttribute('aria-pressed', 'false');
    expect(dialog.queryByTestId('sell-book')).not.toBeInTheDocument();

    await userEvent.click(preset(40));
    await userEvent.click(dialog.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(callsTo('goiHoc/taoMoi')[0]?.json).toMatchObject({
        hocVienId: 8,
        soBuoi: 40,
        donGia: 137500,
      }),
    );
  });

  it('shows the forecast by week with the money, the run-out day and a link to the notice (D1-07)', async () => {
    await render(<HocPhiPage />, '/hoc-phi?tab=du-bao', '/hoc-phi');
    expect(await screen.findByText('Học viên Mẫu 01')).toBeInTheDocument();
    expect(screen.getByText('15/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Quá hạn')).toBeInTheDocument();
    expect(screen.getAllByText('3.000.000').length).toBeGreaterThan(0);
    // No holiday has been entered: the page says the days do not count them yet.
    expect(
      screen.getByText('Chưa tính ngày nghỉ: cơ sở chưa nhập lịch nghỉ.'),
    ).toBeInTheDocument();
    expect(callsTo('hocPhi/duBao')[0]?.json).toMatchObject({ soTuan: 4 });
    await userEvent.selectOptions(screen.getByLabelText('Số tuần'), '12');
    await waitFor(() =>
      expect(callsTo('hocPhi/duBao').at(-1)?.json).toMatchObject({
        soTuan: 12,
      }),
    );
    expect(
      screen.getAllByRole('link', { name: 'Phiếu báo' })[0],
    ).toHaveAttribute(
      'href',
      expect.stringContaining('/hoc-vien/8?tab=hoc-phi&phieu=hien-tai'),
    );
  });

  it('shows a coach the days and no money in the forecast', async () => {
    seesTold = false;
    await render(<HocPhiPage />, '/hoc-phi?tab=du-bao', '/hoc-phi');
    expect(await screen.findByText('Học viên Mẫu 01')).toBeInTheDocument();
    expect(screen.queryByText('3.000.000')).not.toBeInTheDocument();
    expect(screen.queryByText('Dự kiến thu (đồng)')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Phiếu báo' }),
    ).not.toBeInTheDocument();
  });

  it('keeps the tab in the address', async () => {
    await render(<HocPhiPage />, '/hoc-phi', '/hoc-phi');
    await userEvent.click(await screen.findByRole('tab', { name: 'Sổ quỹ' }));
    expect(screen.getByRole('tab', { name: 'Sổ quỹ' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText('HP HS8')).toBeInTheDocument();
  });

  it('shows the cash book of a month with the name of the student', async () => {
    await render(
      <HocPhiPage />,
      '/hoc-phi?tab=ledger&thang=2026-11',
      '/hoc-phi',
    );
    // The month is a filter of the server read; the payment names its student instead of "#id".
    expect(
      await screen.findByRole('link', { name: 'Học viên Mẫu 02 (HS8)' }),
    ).toBeInTheDocument();
    const bangCall = api.mock.calls
      .map(([call]) => call)
      .find((call) => call.path === 'thanhToan/bang');
    expect(bangCall?.query).toMatchObject({
      thang: '2026-11',
      page: '1',
      pageSize: '20',
    });
    expect(
      await screen.findByText('Tổng thu tháng 2026-11'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Học viên #8/u)).not.toBeInTheDocument();
  });

  it('offers the CSV export only to a person who holds the export action of the reports', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render(<HocPhiPage />, '/hoc-phi', '/hoc-phi');
    await screen.findByPlaceholderText(/Nhập tên hoặc mã học viên/u);
    expect(
      screen.queryByRole('button', { name: /Xuất CSV/u }),
    ).not.toBeInTheDocument();
  });

  it('shows the CSV export when the person may export', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.baoCao' },
          actions: ['export'],
        },
      ],
    };
    await render(<HocPhiPage />, '/hoc-phi', '/hoc-phi');
    expect(
      await screen.findByRole('button', { name: /Xuất CSV/u }),
    ).toBeInTheDocument();
  });
});
