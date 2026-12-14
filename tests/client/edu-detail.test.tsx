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
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HocVienChiTietPage from '../../client/pages/edu/hoc-vien-chi-tiet/index.js';
import LopChiTietPage from '../../client/pages/edu/lop-chi-tiet.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

const student = {
  id: 7,
  ma: 'HS00007',
  hoTen: 'Học viên Mẫu 07',
  namSinh: 2016,
  levelKey: 'ma',
  levelOrder: 2,
  lopId: 3,
  coSoId: 1,
  trangThai: 'dang_hoc',
  ghiChuHlv: 'Ghi chú mẫu',
  soBuoiConLai: 4,
};

const profile = {
  hocVien: {
    id: 7,
    ma: 'HS00007',
    hoTen: 'Học viên Mẫu 07',
    levelKey: 'ma',
    trangThai: 'dang_hoc',
    lopId: 3,
    lopTen: 'Lớp Mẫu 3',
    coSoId: 1,
    coSoTen: 'Cơ sở Mẫu 1',
  },
  phuHuynhChinh: {
    id: 11,
    hoTen: 'Phụ huynh Mẫu 11',
    soDienThoai: '0900000011',
    quanHe: 'me',
  },
  tongHop: {
    soBuoiConLai: 4,
    dai: 'binh_thuong',
    canThu: false,
    tongSoBuoiDaMua: 12,
    tongSoBuoiDaHoc: 8,
    vuotSoDu: 0,
    tongTienHocPhi: 1800000,
    tongDaThanhToan: 1000000,
    tongConNoHocPhi: 800000,
    tienSachDaPhat: 40000,
    tienSachDaNop: 10000,
    quySach: -30000,
    congNoSach: 30000,
  },
  hocPhi: {
    cacKy: [
      {
        kySo: 1,
        goiHocId: 41,
        loai: 'mua',
        trangThaiGoi: 'hieu_luc',
        ngayMua: '2026-10-01',
        soBuoi: 12,
        donGia: 150000,
        thanhTien: 1800000,
        daThanhToan: 1000000,
        conNo: 800000,
        daDung: 8,
        conLai: 4,
        tienDo: 67,
      },
    ],
  },
  buoiHoc: [
    {
      diemDanhId: 21,
      buoiHocId: 31,
      stt: 1,
      ngay: '2026-11-03',
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      lopId: 3,
      lopTen: 'Lớp Mẫu 3',
      trangThai: 'co_mat',
      daLamBtvn: true,
      yThucDiem: 8,
      nhanXet: 'Nhận xét mẫu của buổi học',
      soBuoiDaTru: 1,
      kySo: 1,
      vuotSoDu: false,
    },
    {
      diemDanhId: 22,
      buoiHocId: 32,
      stt: 2,
      ngay: '2026-11-05',
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      lopId: 3,
      lopTen: 'Lớp Mẫu 3',
      trangThai: 'vang_co_phep',
      daLamBtvn: false,
      yThucDiem: null,
      nhanXet: '',
      soBuoiDaTru: 0,
      kySo: null,
      vuotSoDu: false,
    },
  ],
  sach: {
    cacLanPhat: [
      {
        id: 1,
        sachId: 5,
        kyHieu: 'CT1',
        tenSach: 'Sách Mẫu 1',
        ngay: '2026-10-02',
        giaBia: 60000,
        uuDai: 10000,
        tienSach: 40000,
        ghiChu: '',
      },
    ],
    daPhat: 40000,
    daNop: 10000,
    conLai: -30000,
    congNo: 30000,
  },
};

let studentFound = true;
let profileAnswer: unknown = profile;
let permissions: AuthorizationSnapshot = {
  unrestricted: true,
  permissions: [],
};
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'hocVien/findOne')
    return { data: studentFound ? student : null };
  if (path === 'hocVien/hoSo360') return { data: profileAnswer };
  if (path === 'kienThuc/hoSo')
    return {
      data: {
        hocVienId: 7,
        levelKey: 'ma',
        capDo: [],
        canBu: [],
      },
    };
  if (path === 'doiSoat/capNhatBuoiHoc') return { data: { success: true } };
  if (path === 'thanhToan/lichSuDoiNgay')
    return {
      data: [
        {
          id: 1,
          ngayCu: '2026-11-04',
          ngayMoi: '2026-11-02',
          nguoiThucHien: 'Kế toán Mẫu',
          luc: '2026-11-05T03:00:00.000Z',
        },
      ],
    };
  if (path === 'thanhToan/doiNgay')
    return {
      data: { id: 9, ngay: '2026-11-01', ngayCu: '2026-11-02', daDoi: true },
    };
  if (path === 'goiHoc/ganBuoiHoc')
    return {
      data: {
        hocVienId: 7,
        goiHocId: 41,
        soBuoiGan: 1,
        soBuoiBoGan: 0,
        ky: { goiHocId: 41, soBuoi: 12, daDung: 9, conLai: 3 },
      },
    };
  // No bank account configured: the notice has no transfer code.
  if (path === 'phieuBao/vietQr')
    return {
      data: {
        cauHinh: false,
        soTienGoiY: null,
        soTien: null,
        noiDungCk: 'HP HS00007',
        url: null,
      },
    };
  if (path === 'nhanXetThang/findMany')
    return {
      data: [
        {
          id: 1,
          hocVienId: 7,
          thang: '2026-10',
          noiDung: 'Con tiến bộ rõ rệt',
          trangThai: 'nhap',
        },
      ],
    };
  if (path === 'nhanXetThang/count') return { data: 1 };
  if (path === 'sachHoc/findMany') return { data: [] };
  if (path === 'sachHoc/count') return { data: 0 };
  if (path === 'lop/findOne')
    return {
      data: {
        id: 3,
        ma: 'L3',
        ten: 'Lớp Mẫu 3',
        coSoId: 1,
        levelKey: 'ma',
        trangThai: 'dang_mo',
      },
    };
  if (path === 'lop/findMany')
    return { data: [{ id: 3, ma: 'L3', ten: 'Lớp Mẫu 3', coSoId: 1 }] };
  if (path === 'coSo/findMany')
    return { data: [{ id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' }] };
  if (path === 'lienKet/findMany')
    return {
      data: [
        {
          id: 1,
          hocVienId: 7,
          phuHuynhId: 11,
          quanHe: 'me',
          lienHeChinh: true,
        },
      ],
    };
  if (path === 'lienKet/count') return { data: 1 };
  if (path === 'phuHuynh/findMany')
    return {
      data: [
        {
          id: 11,
          ma: 'PH00011',
          hoTen: 'Phụ huynh Mẫu 11',
          soDienThoai: '0900000011',
          zalo: null,
        },
      ],
    };
  if (path === 'diemDanh/findMany')
    return {
      data: [
        {
          id: 21,
          buoiHocId: 31,
          hocVienId: 7,
          trangThai: 'co_mat',
          daLamBtvn: true,
          nhanXet: 'Nhận xét mẫu của buổi học',
          soBuoiDaTru: 1,
        },
      ],
    };
  if (path === 'diemDanh/count') return { data: 1 };
  if (path === 'buoiHoc/findMany')
    return {
      data: [
        {
          id: 31,
          lopId: 3,
          ngay: '2026-11-03',
          gioBatDau: '18:00',
          gioKetThuc: '19:30',
          trangThai: 'da_diem_danh',
        },
      ],
    };
  if (path === 'buoiHoc/count') return { data: 1 };
  if (path === 'goiHoc/findMany')
    return {
      data: [
        {
          id: 41,
          hocVienId: 7,
          soBuoi: 12,
          donGia: 150000,
          thanhTien: 1800000,
          ngayMua: '2026-10-01',
          trangThai: 'hieu_luc',
        },
      ],
    };
  if (path === 'goiHoc/count') return { data: 1 };
  if (path === 'goiHoc/chiTiet')
    return {
      data: {
        goiHoc: { id: 41, soBuoi: 12 },
        daDung: 1,
        conLai: 11,
        vuotSoDu: 0,
        cacBuoi: [
          {
            stt: 1,
            diemDanhId: 21,
            buoiHocId: 31,
            lopId: 3,
            ngay: '2026-11-03',
            gioBatDau: '18:00',
            trangThai: 'co_mat',
            soBuoi: 1,
          },
        ],
      },
    };
  if (path === 'soDuNhatKy/findMany')
    return {
      data: [
        {
          id: 51,
          hocVienId: 7,
          thayDoi: -1,
          soDuSau: 4,
          lyDo: 'diem_danh',
          createdAt: '2026-11-03T11:00:00.000Z',
        },
      ],
    };
  if (path === 'soDuNhatKy/count') return { data: 1 };
  if (path === 'hocVien/findMany')
    return {
      data: [{ ...student, ghiChuHlv: null }],
    };
  if (path === 'hocVien/count') return { data: 1 };
  if (path === 'lopLich/findMany')
    return {
      data: [
        { id: 61, lopId: 3, thu: 3, gioBatDau: '18:00', gioKetThuc: '19:30' },
      ],
    };
  if (path === 'lopLich/count') return { data: 1 };
  // The dated log of the class (E-07): two coach changes, the older one already taken back, and a timetable change.
  if (path.replace(/^\//u, '') === 'lop/moc/danhSach')
    return {
      data: {
        moc: [
          {
            id: 3,
            loai: 'lich',
            ngayApDung: '2027-01-12',
            hlvTruoc: null,
            hlvSau: null,
            lichTruoc: [{ thu: 3, gioBatDau: '17:30', gioKetThuc: '19:00' }],
            lichSau: [{ thu: 3, gioBatDau: '18:00', gioKetThuc: '19:30' }],
            trangThai: 'hieu_luc',
            nguoiTaoId: 'u-admin',
            createdAt: '2027-01-05T02:00:00.000Z',
          },
          {
            id: 2,
            loai: 'hlv',
            ngayApDung: '2027-01-10',
            hlvTruoc: 'u-a',
            hlvSau: 'u-b',
            trangThai: 'hieu_luc',
            lichTruoc: [],
            lichSau: [],
            nguoiTaoId: 'u-admin',
            createdAt: '2027-01-04T02:00:00.000Z',
          },
          {
            id: 1,
            loai: 'hlv',
            ngayApDung: '2027-01-06',
            hlvTruoc: 'u-a',
            hlvSau: 'u-c',
            trangThai: 'da_go',
            lichTruoc: [],
            lichSau: [],
            nguoiTaoId: 'u-admin',
            createdAt: '2027-01-03T02:00:00.000Z',
          },
        ],
        moiNhat: { hlv: 2, lich: 3 },
        ten: {
          'u-a': 'HLV Mẫu A',
          'u-b': 'HLV Mẫu B',
          'u-c': 'HLV Mẫu C',
          'u-admin': 'Quản trị Mẫu',
        },
      },
    };
  if (
    path.replace(/^\//u, '') === 'lop/moc/go' ||
    path.replace(/^\//u, '') === 'lop/moc/tao'
  )
    return { data: { sua: 1, bo: 0, vuong: [], tao: 0 } };
  if (path.replace(/^\//u, '') === 'hlv/danhSach')
    return {
      data: [
        { id: 'u-a', name: 'HLV Mẫu A' },
        { id: 'u-b', name: 'HLV Mẫu B' },
      ],
    };
  if (path === 'lop/updateOne') return { data: { id: 3 } };
  void json;
  return new Response(null, { status: 404 });
});

async function render(route: string) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/hoc-vien/:id' element={<HocVienChiTietPage />} />
        <Route path='/lop/:id' element={<LopChiTietPage />} />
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

const callsTo = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

describe('student file', () => {
  beforeEach(() => {
    api.mockClear();
    studentFound = true;
    profileAnswer = profile;
    permissions = { unrestricted: true, permissions: [] };
  });

  it('opens on the overview with the numbers of the server and the milestones of each term', async () => {
    await render('/hoc-vien/7');
    expect(
      await screen.findByRole('heading', { name: 'Học viên Mẫu 07' }),
    ).toBeInTheDocument();
    // The student is read by id, never as one of a list; the numbers come from the one answer of the file.
    expect(callsTo('hocVien/findOne')[0]?.json).toMatchObject({
      filter: { id: 7 },
    });
    expect(callsTo('hocVien/hoSo360')[0]?.json).toEqual({ hocVienId: 7 });
    // The A4 sheet is in the page too (shown on paper only), so look inside the open tab.
    const overview = within(await screen.findByRole('tabpanel'));
    expect(await overview.findByText('Kỳ 1 (12 buổi)')).toBeInTheDocument();
    expect(overview.getByText('Đã học 8 / 12 buổi')).toBeInTheDocument();
    expect(overview.getByText('Đã nộp: 1.000.000 đ')).toBeInTheDocument();
    expect(overview.getByText('Còn nợ: 800.000 đ')).toBeInTheDocument();
    // Seven tabs for a person who may view everything (the permissions arrive after the page, so wait for them).
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Tổng quan',
        'Buổi học',
        'Học phí',
        'Sách & quỹ',
        'Kiến thức',
        'Nhận xét',
        'Phụ huynh',
      ]),
    );
  });

  it('keeps the active tab in the address and opens a tab named by it', async () => {
    await render('/hoc-vien/7?tab=buoi-hoc&ky=1');
    // The term filter of the address applies: the session of term 1 is there, the one that deducted nothing is not.
    const link = await screen.findByText('2026-11-03', { selector: 'a' });
    const sessions = within(link.closest('[role="tabpanel"]') as HTMLElement);
    expect(
      await sessions.findByText('Nhận xét mẫu của buổi học'),
    ).toBeInTheDocument();
    expect(sessions.getByText('2026-11-03')).toBeInTheDocument();
    expect(sessions.queryByText('2026-11-05')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Buổi học' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await userEvent.click(screen.getByRole('tab', { name: 'Học phí' }));
    expect(await screen.findByText('1.800.000')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Học phí' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // The balance history is read page by page, newest first.
    expect(callsTo('soDuNhatKy/findMany')[0]?.json).toMatchObject({
      limit: 25,
      offset: 0,
    });
    expect(await screen.findByText('Điểm danh')).toBeInTheDocument();
    // A term opens its sessions on the sessions tab, filtered to it.
    expect(screen.getByRole('link', { name: 'Xem buổi' })).toHaveAttribute(
      'href',
      expect.stringContaining('tab=buoi-hoc&ky=1'),
    );
  });

  it('shows the books and the fund, the comments, the parents and the knowledge tab', async () => {
    await render('/hoc-vien/7?tab=sach-quy');
    expect(
      await screen.findByText('Sách Mẫu 1', { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText('-30.000')).toBeInTheDocument();
    // The fund is part of the student file: the report of every student's fund is not asked for.
    expect(callsTo('quySach/xem')).toHaveLength(0);

    await userEvent.click(screen.getByRole('tab', { name: 'Nhận xét' }));
    expect(await screen.findByText('Con tiến bộ rõ rệt')).toBeInTheDocument();
    expect(callsTo('nhanXetThang/findMany')[0]?.json).toMatchObject({
      limit: 25,
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Phụ huynh' }));
    expect(await screen.findByText('Phụ huynh Mẫu 11')).toBeInTheDocument();
    expect(screen.getByText('Mẹ')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Kiến thức' }));
    // The knowledge tab asks for the student's own tree, not for the profile again.
    expect(await screen.findByText('Cần bù')).toBeInTheDocument();
    expect(callsTo('kienThuc/hoSo')[0]?.json).toEqual({ hocVienId: 7 });
  });

  it('quick-edits a session and reads the file again', async () => {
    await render('/hoc-vien/7?tab=buoi-hoc');
    const row = (
      await screen.findByText('2026-11-03', { selector: 'a' })
    ).closest('tr') as HTMLElement;
    await userEvent.click(
      await within(row).findByRole('button', {
        name: 'Sửa thông tin buổi học',
      }),
    );
    const comment = await screen.findByLabelText('Nhận xét của giáo viên');
    await userEvent.clear(comment);
    await userEvent.type(comment, 'Con làm bài tốt');
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(callsTo('doiSoat/capNhatBuoiHoc')).toHaveLength(1),
    );
    expect(callsTo('doiSoat/capNhatBuoiHoc')[0]?.json).toMatchObject({
      diemDanhId: 21,
      trangThai: 'co_mat',
      nhanXet: 'Con làm bài tốt',
    });
    await waitFor(() => expect(callsTo('hocVien/hoSo360')).toHaveLength(2));
  });

  it('offers a coach only the tabs they may view and shows no tuition', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.diemDanh' },
          actions: ['view'],
        },
      ],
    };
    profileAnswer = { ...profile, hocPhi: null, sach: null };
    await render('/hoc-vien/7');
    expect(await screen.findByRole('tab', { name: 'Tổng quan' })).toBeVisible();
    expect(await screen.findByRole('tab', { name: 'Buổi học' })).toBeVisible();
    for (const hidden of ['Học phí', 'Sách & quỹ', 'Nhận xét', 'Phụ huynh'])
      expect(
        screen.queryByRole('tab', { name: hidden }),
      ).not.toBeInTheDocument();
    // A tab the person may not open falls back to the overview, whatever the address says.
    expect(callsTo('goiHoc/findMany')).toHaveLength(0);
    expect(callsTo('soDuNhatKy/findMany')).toHaveLength(0);
    expect(callsTo('lienKet/findMany')).toHaveLength(0);
    expect(
      screen.queryByRole('link', { name: 'Thu phí' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xuất CSV' }),
    ).not.toBeInTheDocument();
    // No notice of a tuition term either: it is made of the terms.
    expect(
      screen.queryByRole('button', { name: 'Phiếu báo phụ huynh' }),
    ).not.toBeInTheDocument();
  });

  it('opens the notice of the term in use for the parent and keeps it in the address', async () => {
    await render('/hoc-vien/7');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Phiếu báo phụ huynh' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      dialog.getByRole('heading', { name: 'Phiếu báo kỳ học phí' }),
    ).toBeInTheDocument();
    expect(dialog.getByLabelText('Kỳ học phí')).toHaveValue('1');
    // The picture and the message are made of the answer the page already holds: the file is not asked for again.
    expect(
      dialog.getByRole('img', {
        name: 'Phiếu báo Kỳ 1 (12 buổi) của Học viên Mẫu 07',
      }),
    ).toBeInTheDocument();
    const message = (
      dialog.getByLabelText('Lời nhắn gửi kèm') as HTMLTextAreaElement
    ).value;
    expect(message).toContain('- Đã học 8/12 buổi, còn lại 4 buổi');
    expect(message).toContain('- Các ngày đã học: 03/11/2026');
    expect(message).toContain('Đang học: còn 4 buổi.');
    expect(callsTo('hocVien/hoSo360')).toHaveLength(1);

    await userEvent.click(dialog.getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('opens the notice an address names, and only for a person who sees the tuition', async () => {
    const first = await render('/hoc-vien/7?tab=hoc-phi&phieu=hien-tai');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    // The page behind an open dialog is hidden from assistive technology, so the tab is looked up as hidden.
    expect(
      screen.getByRole('tab', { name: 'Học phí', hidden: true }),
    ).toHaveAttribute('aria-selected', 'true');
    first.unmount();

    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.diemDanh' },
          actions: ['view'],
        },
      ],
    };
    profileAnswer = { ...profile, hocPhi: null, sach: null };
    await render('/hoc-vien/7?phieu=hien-tai');
    expect(await screen.findByRole('tab', { name: 'Buổi học' })).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('marks a Lark term of unknown price and lists every payment with its term', async () => {
    const term = profile.hocPhi.cacKy[0];
    profileAnswer = {
      ...profile,
      hocPhi: {
        cacKy: [
          term,
          {
            ...term,
            kySo: 2,
            goiHocId: 42,
            ngayMua: '2026-11-01',
            soBuoi: 15,
            donGia: 0,
            thanhTien: 0,
            daThanhToan: 0,
            conNo: 0,
            daDung: 0,
            conLai: 15,
            tienDo: 0,
            chuaRoTien: true,
          },
        ],
        cacLanNop: [
          {
            id: 9,
            ngay: '2026-11-02',
            soTien: 480000,
            hinhThuc: 'khong_ro',
            kySo: null,
          },
          {
            id: 8,
            ngay: '2026-10-01',
            soTien: 1000000,
            hinhThuc: 'tien_mat',
            kySo: 1,
          },
        ],
      },
    };
    await render('/hoc-vien/7?tab=hoc-phi');
    expect(await screen.findByText('Các lần nộp tiền')).toBeInTheDocument();
    // The term of unknown price says so instead of 0 đ, and is not "not paid".
    expect(screen.getAllByText('Chưa rõ')).toHaveLength(2);
    expect(screen.getByText('Chưa rõ số tiền')).toBeInTheDocument();
    expect(screen.getByText('480.000')).toBeInTheDocument();
    expect(screen.getByText('Chưa gắn kỳ')).toBeInTheDocument();
    expect(screen.getByText('Không rõ')).toBeInTheDocument();
    expect(screen.getByText('Kỳ 1')).toBeInTheDocument();
  });

  it('lets who may correct the day move a payment to the day the parent really paid, and shows the earlier corrections', async () => {
    const term = profile.hocPhi.cacKy[0];
    profileAnswer = {
      ...profile,
      hocPhi: {
        cacKy: [term],
        cacLanNop: [
          {
            id: 9,
            ngay: '2026-11-02',
            soTien: 480000,
            hinhThuc: 'chuyen_khoan',
            kySo: 1,
            soPhieu: 'BL-000009',
          },
        ],
      },
    };
    await render('/hoc-vien/7?tab=hoc-phi');
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Thao tác cho phiếu thu BL-000009',
      }),
    );
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Sửa ngày nộp' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    // The corrections made before are listed, with who made them.
    expect(await dialog.findByText(/Kế toán Mẫu/u)).toBeInTheDocument();
    const field = dialog.getByLabelText(/Ngày nộp thực tế/u);
    const save = dialog.getByRole('button', { name: 'Lưu ngày' });
    // The day it already has is not a change.
    expect(save).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, '2026-11-01');
    await userEvent.click(save);
    await waitFor(() => expect(callsTo('thanhToan/doiNgay')).toHaveLength(1));
    expect(callsTo('thanhToan/doiNgay')[0]?.json).toEqual({
      id: 9,
      ngay: '2026-11-01',
    });
  });

  it('falls back to the overview when the address names a tab the person may not open', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.diemDanh' },
          actions: ['view'],
        },
      ],
    };
    profileAnswer = { ...profile, hocPhi: null, sach: null };
    await render('/hoc-vien/7?tab=hoc-phi');
    expect(
      await screen.findByRole('tab', { name: 'Tổng quan' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(callsTo('soDuNhatKy/findMany')).toHaveLength(0);
  });

  it('lets authorized staff select sessions and assign them to any tuition term from both Sessions and Tuition tabs', async () => {
    const baseTerm = profile.hocPhi.cacKy[0];
    profileAnswer = {
      ...profile,
      hocPhi: {
        cacKy: [
          baseTerm,
          {
            ...baseTerm,
            kySo: 2,
            goiHocId: 42,
            ngayMua: '2026-11-01',
            soBuoi: 10,
            daDung: 0,
            conLai: 10,
            soBuoiGanTay: 0,
            tienDo: 0,
          },
        ],
      },
      buoiHoc: [
        { ...profile.buoiHoc[0], goiHocId: 41, ganTayGoiHocId: null },
        {
          ...profile.buoiHoc[0],
          diemDanhId: 23,
          buoiHocId: 33,
          stt: 3,
          ngay: '2026-11-07',
          goiHocId: 41,
          ganTayGoiHocId: 41,
        },
        { ...profile.buoiHoc[1], goiHocId: null, ganTayGoiHocId: null },
      ],
    };
    await render('/hoc-vien/7?tab=buoi-hoc');
    const freeBox = await screen.findByRole('checkbox', {
      name: 'Chọn buổi ngày 2026-11-05',
    });
    expect(freeBox).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Chọn buổi ngày 2026-11-03' }),
    );
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Chọn buổi ngày 2026-11-07' }),
    );
    expect(screen.getByText('Đã chọn 2 buổi học')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Đưa vào kỳ học phí' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.selectOptions(
      dialog.getByLabelText('Kỳ nộp học phí đích'),
      '42',
    );
    expect(dialog.getByText('Đã học 2 / 10 · Buổi tồn: 8')).toBeInTheDocument();
    await userEvent.click(dialog.getByRole('button', { name: 'Lưu gắn kỳ' }));
    await waitFor(() => expect(callsTo('goiHoc/ganBuoiHoc')).toHaveLength(1));
    expect(callsTo('goiHoc/ganBuoiHoc')[0]?.json).toEqual({
      hocVienId: 7,
      goiHocId: 42,
      diemDanhIds: [21, 23],
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Học phí' }));
    expect(await screen.findByText('Buổi tồn')).toBeInTheDocument();
    const pickButtons = screen.getAllByRole('button', { name: 'Chọn buổi' });
    await userEvent.click(pickButtons[0]!);
    const pickDialog = within(await screen.findByRole('dialog'));
    expect(
      pickDialog.getByRole('heading', {
        name: 'Chọn buổi học cho Kỳ 1 (12 buổi)',
      }),
    ).toBeInTheDocument();
    const boxes = pickDialog.getAllByRole('checkbox');
    await userEvent.click(boxes[0]!);
    await userEvent.click(boxes[1]!);
    await userEvent.click(pickDialog.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(callsTo('goiHoc/ganBuoiHoc')).toHaveLength(2));
    expect(callsTo('goiHoc/ganBuoiHoc')[1]?.json).toEqual({
      hocVienId: 7,
      goiHocId: 41,
      diemDanhIds: [21],
      boGanIds: [23],
    });
  });

  it('lists uncounted historical sessions in the term picker and projects their deduction before saving', async () => {
    const baseTerm = profile.hocPhi.cacKy[0];
    profileAnswer = {
      ...profile,
      hocPhi: {
        cacKy: [
          {
            ...baseTerm,
            kySo: 1,
            goiHocId: 41,
            soBuoi: 10,
            daDung: 0,
            conLai: 10,
            soBuoiGanTay: 0,
            tienDo: 0,
          },
        ],
      },
      buoiHoc: [
        {
          ...profile.buoiHoc[0],
          diemDanhId: 51,
          buoiHocId: 61,
          stt: 1,
          ngay: '2026-10-15',
          soBuoiDaTru: 0,
          kySo: null,
          goiHocId: null,
          ganTayGoiHocId: null,
          chuaTinhSoDu: true,
        },
        {
          ...profile.buoiHoc[1],
          diemDanhId: 52,
          buoiHocId: 62,
          stt: 2,
          ngay: '2026-10-20',
          soBuoiDaTru: 0,
          kySo: null,
          goiHocId: null,
          ganTayGoiHocId: null,
        },
      ],
    };
    await render('/hoc-vien/7?tab=hoc-phi');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Chọn buổi' }),
    );
    const pickDialog = within(await screen.findByRole('dialog'));
    expect(pickDialog.getByText('2026-10-15')).toBeInTheDocument();
    expect(pickDialog.getByText('Chưa trừ buổi')).toBeInTheDocument();
    expect(pickDialog.queryByText('2026-10-20')).not.toBeInTheDocument();
    await userEvent.click(pickDialog.getByRole('checkbox'));
    expect(
      pickDialog.getByText(
        /1 buổi chưa trừ số dư sẽ được chuyển sang tính số dư/,
      ),
    ).toBeInTheDocument();
    await userEvent.click(pickDialog.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(callsTo('goiHoc/ganBuoiHoc')).toHaveLength(1));
    expect(callsTo('goiHoc/ganBuoiHoc')[0]?.json).toEqual({
      hocVienId: 7,
      goiHocId: 41,
      diemDanhIds: [51],
      boGanIds: [],
    });
  });

  it('hides session-to-term assignment controls when the user lacks package manage permission', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.diemDanh' },
          actions: ['view'],
        },
        {
          resource: { type: 'composite', id: 'edu.goiHoc' },
          actions: ['view'],
        },
        {
          resource: { type: 'composite', id: 'edu.soDu' },
          actions: ['view'],
        },
      ],
    };
    await render('/hoc-vien/7?tab=buoi-hoc');
    await screen.findByText('2026-11-03', { selector: 'a' });
    expect(
      screen.queryByRole('checkbox', { name: 'Chọn buổi ngày 2026-11-03' }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Học phí' }));
    expect(await screen.findByText('Buổi tồn')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Chọn buổi' }),
    ).not.toBeInTheDocument();
  });

  it('says "not found" for a student the person may not see, and keeps the other tabs closed', async () => {
    studentFound = false;
    await render('/hoc-vien/9');
    expect(
      await screen.findByRole('heading', { name: 'Không tìm thấy học viên' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(callsTo('hocVien/hoSo360')).toHaveLength(0);
    expect(callsTo('diemDanh/findMany')).toHaveLength(0);
  });
});

describe('class page', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows the timetable, the students with links to their files and the sessions', async () => {
    await render('/lop/3');
    expect(
      await screen.findByRole('heading', { name: 'Lớp Mẫu 3' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Cơ sở Mẫu 1')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Lịch học' }));
    expect(await screen.findByText('Thứ 3')).toBeInTheDocument();
    expect(screen.getByText('18:00 – 19:30')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Học viên' }));
    const link = await screen.findByRole('link', { name: 'Học viên Mẫu 07' });
    expect(link).toHaveAttribute(
      'href',
      expect.stringMatching(/\/hoc-vien\/7$/),
    );
    expect(JSON.stringify(callsTo('hocVien/findMany')[0]?.json)).toContain(
      '"value":3',
    );

    await userEvent.click(screen.getByRole('tab', { name: 'Các buổi học' }));
    const row = (await screen.findByText('2026-11-03')).closest('tr');
    expect(row).not.toBeNull();
    await waitFor(() =>
      expect(
        within(row as HTMLElement).getByText('Đã điểm danh'),
      ).toBeInTheDocument(),
    );
  });

  it('lists the dated changes of the class and takes back only the newest of each kind (E-07)', async () => {
    permissions = { unrestricted: true, permissions: [] };
    await render('/lop/3?tab=schedule');
    const log = await screen.findByRole('region', {
      name: 'Lịch sử đổi lịch và HLV chính',
    });
    const rows = (await within(log).findAllByRole('row')).slice(1);
    expect(rows).toHaveLength(3);
    expect(
      within(rows[0] as HTMLElement).getByText('Lịch học'),
    ).toBeInTheDocument();
    expect(
      within(rows[0] as HTMLElement).getByText('Thứ 3 17:30–19:00'),
    ).toBeInTheDocument();
    expect(
      within(rows[1] as HTMLElement).getByText('HLV Mẫu B'),
    ).toBeInTheDocument();
    // The newest change of each kind has the button; the one taken back says so and has none.
    expect(within(log).getAllByRole('button', { name: 'Gỡ' })).toHaveLength(2);
    expect(
      within(rows[2] as HTMLElement).getByText('Đã gỡ'),
    ).toBeInTheDocument();

    await userEvent.click(
      within(rows[1] as HTMLElement).getByRole('button', { name: 'Gỡ' }),
    );
    const dialog = await screen.findByRole('dialog');
    // A preview first: the same request, not applied.
    expect(
      await within(dialog).findByText('Sẽ sửa 1 buổi, bỏ 0 buổi.'),
    ).toBeInTheDocument();
    const goCalls = () =>
      api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.path.replace(/^\//u, '') === 'lop/moc/go');
    expect(goCalls()[0]?.json).toEqual({ mocId: 2, apDung: false });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Gỡ' }));
    await waitFor(() =>
      expect(goCalls().at(-1)?.json).toEqual({ mocId: 2, apDung: true }),
    );
  });

  it('changes the main coach of a class from a day, never through the record API (E-07)', async () => {
    permissions = { unrestricted: true, permissions: [] };
    await render('/lop/3');
    await userEvent.click(await screen.findByRole('button', { name: 'Sửa' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.selectOptions(
      await within(dialog).findByLabelText('Mã tài khoản HLV'),
      'u-b',
    );
    expect(
      await within(dialog).findByText('Sẽ sửa 1 buổi, bỏ 0 buổi.'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(
        api.mock.calls.some(([call]) => call.path === 'lop/updateOne'),
      ).toBe(true),
    );
    const all = api.mock.calls.map(([call]) => call);
    const saved = all.filter(
      (call) =>
        call.path.replace(/^\//u, '') === 'lop/moc/tao' &&
        (call.json as { apDung?: boolean }).apDung === true,
    );
    expect(saved).toHaveLength(1);
    expect(saved[0]?.json).toMatchObject({
      lopId: 3,
      loai: 'hlv',
      hlvId: 'u-b',
    });
    const update = all.find((call) => call.path === 'lop/updateOne');
    expect(JSON.stringify(update?.json)).not.toContain('hlvId');
  });
});
