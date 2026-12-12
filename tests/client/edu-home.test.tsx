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
import { screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EduHome from '../../client/pages/edu/home.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let canThu: { tong: number; chuaBao: number } | null;
let choBu: unknown[] = [];
const today = () => ({
  ngay: '2026-12-07',
  coSo: [{ id: 1, ten: 'Cơ sở Mẫu' }],
  lich: [
    {
      id: 5,
      lopId: 1,
      lop: 'Lớp Mẫu 1',
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      siSo: 8,
      daDiemDanh: 0,
      trangThai: 'du_kien',
      lyDo: null,
    },
    {
      id: 6,
      lopId: 2,
      lop: 'Lớp Mẫu 2',
      gioBatDau: '19:00',
      gioKetThuc: '20:30',
      siSo: 6,
      daDiemDanh: 0,
      trangThai: 'huy',
      lyDo: 'HLV ốm',
    },
  ],
  diemDanh: { daDiemDanh: 0, tong: 1 },
  sapHet: { tong: 7, conIt: 5, vuotGoi: 2, nguong: 2 },
  nghiNhieu: {
    tong: 1,
    hocVien: [{ id: 9, ma: 'HS9', hoTen: 'Học viên Vắng', soBuoiVang: 3 }],
  },
  canThu,
  thietLap: [
    {
      coSoId: 1,
      ten: 'Cơ sở Mẫu',
      buoc: {
        lop: true,
        lich: false,
        hlv: false,
        hocVien: false,
        buoiHoc: false,
      },
    },
  ],
});
const getSession = vi.fn(async () => ({ data: null }));
let many = false;
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'trangChu/homNay') return { data: today() };
  if (path === 'buoiHoc/choBu')
    return { data: { tong: choBu.length, buoi: choBu } };
  if (path === 'trangChu/tomTat')
    return { data: { homNay: [], chuaDiemDanh: [] } };
  if (path === 'soDu/canhBao')
    return { data: { nguong: 2, tong: 0, hocVien: [] } };
  if (path === 'hocVien/count' || path === 'lop/count') return { data: 3 };
  if (path === 'viec/cuaToi')
    return {
      data: {
        tong: 2,
        quaHan: 1,
        hetHan: 1,
        viec: [
          {
            id: 1,
            noiDung: 'Nhắc cô Mẫu gửi bảng thù lao',
            hanXuLy: '2000-01-01',
            quaHan: true,
          },
          {
            id: 2,
            noiDung: 'Gọi nhà Mẫu về sách',
            hanXuLy: null,
            quaHan: false,
          },
        ],
      },
    };
  if (path === 'lienHe/findMany' && many)
    return {
      // The server sorts by `ngayNhac`; 150 contacts are due and one is not yet.
      data: Array.from({ length: 151 }, (_, index) => ({
        id: index + 1,
        hoTen: `Liên hệ ${String(index + 1).padStart(3, '0')}`,
        soDienThoai: '0900000000',
        trangThai: 'moi',
        ngayNhac: index < 150 ? '2000-01-01' : '2999-01-01',
      })).slice(
        Number((json as { offset?: number } | undefined)?.offset ?? 0),
        Number((json as { offset?: number } | undefined)?.offset ?? 0) +
          Number((json as { limit?: number } | undefined)?.limit ?? 100),
      ),
    };
  if (path === 'lienHe/findMany')
    return {
      data: [
        {
          id: 1,
          hoTen: 'Phụ huynh Đến Hạn',
          soDienThoai: '0900000001',
          trangThai: 'moi',
          ngayNhac: '2000-01-01',
        },
        {
          id: 2,
          hoTen: 'Phụ huynh Chưa Đến',
          soDienThoai: '0900000002',
          trangThai: 'moi',
          ngayNhac: '2999-01-01',
        },
      ],
    };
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

describe('home page', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: true, permissions: [] };
    many = false;
    canThu = { tong: 4, chuaBao: 3 };
    choBu = [];
  });

  it('shows the four tiles, the schedule of the day and the setup checklist', async () => {
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText('0/1')).toBeInTheDocument();
    expect(screen.getByText('Cần thu học phí')).toBeInTheDocument();
    expect(screen.getByText(/chưa báo phụ huynh: 3/u)).toBeInTheDocument();
    expect(
      screen.getByText(/5 còn ≤ 2 buổi · 2 vượt gói/u),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Điểm danh' })).toHaveAttribute(
      'href',
      '/diem-danh?buoi=5',
    );
    expect(screen.getByText(/Đã hủy: HLV ốm/u)).toBeInTheDocument();
    expect(screen.getByText(/Thiết lập Cơ sở Mẫu/u)).toBeInTheDocument();
  });

  it('shows no money tile when the server sends none', async () => {
    canThu = null;
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText('0/1')).toBeInTheDocument();
    expect(screen.queryByText('Cần thu học phí')).not.toBeInTheDocument();
  });

  it('lists only the open admissions contacts whose call-back day has come', async () => {
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText(/Phụ huynh Đến Hạn/u)).toBeInTheDocument();
    expect(screen.queryByText(/Phụ huynh Chưa Đến/u)).not.toBeInTheDocument();
    // Closed contacts are left out by the server: the request asks for open ones only.
    const request = api.mock.calls.find(
      ([call]) => call.path === 'lienHe/findMany',
    )?.[0];
    expect(JSON.stringify(request?.json)).toContain('dang_cham_soc');
    expect(JSON.stringify(request?.json)).not.toContain('da_chot');
  });

  it('shows every due contact when more than 100 are due (the server is read page by page)', async () => {
    many = true;
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText(/150 liên hệ/u)).toBeInTheDocument();
    expect(screen.getByText('Liên hệ 150')).toBeInTheDocument();
    expect(screen.queryByText('Liên hệ 151')).not.toBeInTheDocument();
  });

  it('leaves the card out for a role without the admissions permission', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render(<EduHome />, '/', '/');
    await waitFor(() =>
      expect(
        api.mock.calls.some(([request]) => request.path === 'trangChu/tomTat'),
      ).toBe(true),
    );
    expect(
      api.mock.calls.some(([request]) => request.path === 'lienHe/findMany'),
    ).toBe(false);
  });

  it('lists my open tasks with the late and expired counts, and links to the to-do list', async () => {
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText('Việc của tôi')).toBeInTheDocument();
    expect(
      screen.getByText('Nhắc cô Mẫu gửi bảng thù lao'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('2 việc đang chờ · 1 quá hạn · 1 hết hạn xử lý'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Mở việc cần xử lý →' }),
    ).toHaveAttribute('href', '/viec');
  });

  it('leaves the task card out, and never asks, without the to-do list', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render(<EduHome />, '/', '/');
    await waitFor(() =>
      expect(
        api.mock.calls.some(([request]) => request.path === 'trangChu/tomTat'),
      ).toBe(true),
    );
    expect(
      api.mock.calls.some(([request]) => request.path === 'viec/cuaToi'),
    ).toBe(false);
    expect(screen.queryByText('Việc của tôi')).toBeNull();
  });

  it('lists postponed sessions still waiting for a make-up, with their deadline (E-03)', async () => {
    choBu = [
      {
        id: 11,
        lopId: 1,
        lop: 'Lớp Hoãn 1',
        ngay: '2026-12-01',
        gioBatDau: '17:30',
        gioKetThuc: '19:00',
        lyDoNghi: 'HLV ốm',
        buSauHan: '2026-12-05',
        quaHan: true,
      },
      {
        id: 12,
        lopId: 2,
        lop: 'Lớp Hoãn 2',
        ngay: '2026-12-02',
        gioBatDau: '18:00',
        gioKetThuc: '19:30',
        lyDoNghi: 'HLV ốm',
        buSauHan: null,
        quaHan: false,
      },
    ];
    await render(<EduHome />, '/', '/');
    expect(await screen.findByText('Buổi hoãn chưa bù')).toBeInTheDocument();
    expect(screen.getByText('Lớp Hoãn 1')).toBeInTheDocument();
    expect(screen.getByText('Quá hạn 05/12/2026')).toBeInTheDocument();
    expect(screen.getByText('Chưa có hạn')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Xử lý' })[0]).toHaveAttribute(
      'href',
      '/diem-danh?buoi=11',
    );
  });

  it('asks for no postponed sessions without the permission to call sessions off', async () => {
    permissions = { unrestricted: false, permissions: [] };
    choBu = [{ id: 11 }];
    await render(<EduHome />, '/', '/');
    await waitFor(() =>
      expect(
        api.mock.calls.some(([request]) => request.path === 'trangChu/tomTat'),
      ).toBe(true),
    );
    expect(
      api.mock.calls.some(([request]) => request.path === 'buoiHoc/choBu'),
    ).toBe(false);
    expect(screen.queryByText('Buổi hoãn chưa bù')).not.toBeInTheDocument();
  });

  it('links the coach profiles shortcut to the page that exists', async () => {
    await render(<EduHome />, '/', '/');
    const link = await screen.findByRole('link', { name: /Hồ sơ giáo viên/u });
    // The coach profiles page lives at /giao-vien (client/routes.ts); /ho-so-gv leads nowhere.
    expect(link).toHaveAttribute('href', '/giao-vien');
  });
});
