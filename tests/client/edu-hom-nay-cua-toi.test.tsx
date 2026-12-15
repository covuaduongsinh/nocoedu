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
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HomNayCuaToiPage from '../../client/pages/edu/hom-nay-cua-toi/index.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

const record: AuthorizationSnapshot = {
  unrestricted: false,
  permissions: [
    {
      resource: { type: 'composite', id: 'edu.diemDanh' },
      actions: ['record'],
    },
    {
      resource: { type: 'composite', id: 'edu.kienThuc' },
      actions: ['record'],
    },
  ],
};
let saveFails = false;
let marksFail = false;
let savedMarks: Record<string, unknown>[] = [];
let visitors: Record<string, unknown>[] = [];
let sessions: Record<string, unknown>[] = [];
let lich: Record<string, unknown> = {};
let userId = 'hlv-1';
let pointsOn = false;
const getSession = vi.fn(async () => ({
  data: {
    user: { id: userId, name: 'HLV Mẫu', email: 'hlv@example.com' },
    session: { id: 's1', userId },
  },
}));
const today = (patch: Record<string, unknown> = {}) => ({
  id: 5,
  lopId: 1,
  lop: 'Lớp Mẫu 1',
  levelKey: 'tot',
  gioBatDau: '17:30',
  gioKetThuc: '19:00',
  vaiTro: 'chinh',
  trangThai: 'du_kien',
  siSo: 2,
  chonKyNang: false,
  ...patch,
});

const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: record };
  if (path === 'homNay/cuaToi')
    return { data: { ngay: '2027-01-10', buoi: sessions, ...lich } };
  if (path === 'chamCong/cuaToi')
    return {
      data: {
        truocKyLuong: false,
        rows: [
          {
            soBuoiChinh: 7,
            soBuoiTroGiang: 2,
            chinhTayChinh: 1,
            chinhTayTroGiang: 0,
            tong: 999999,
            // E-08: the sentence; its money part must never reach this screen.
            phepTinh: {
              khop: true,
              ve: [
                { loai: 'lichLop', soBuoi: 8 },
                { loai: 'hoanHuy', soBuoi: 1 },
                { loai: 'troGiang', soBuoi: 2 },
              ],
              soBuoiTinhCong: 9,
              tien: [
                {
                  vaiTro: 'chinh',
                  soBuoi: 7,
                  donGia: 777_000,
                  bac: 'hoSo',
                  thanhTien: 5_439_000,
                },
              ],
              chinhTay: [],
              thuong: 0,
              khoanThem: 0,
              tong: 999999,
            },
          },
        ],
      },
    };
  if (path === 'buoiHoc/danhSachDiemDanh')
    return marksFail
      ? new Response(null, { status: 500 })
      : {
          data: {
            hocVien: [
              { id: 7, hoTen: 'Học viên Mẫu 01', soBuoiConLai: 8 },
              { id: 8, hoTen: 'Học viên Mẫu 02', soBuoiConLai: 8 },
              ...visitors,
            ],
            diemDanh: savedMarks,
          },
        };
  if (path === 'diemThuong/buoi')
    return { data: { bat: pointsOn, toiDa: 3, daKhen: { '8': 3 } } };
  if (path === 'diemThuong/khen') return { data: { daKhen: 2 } };
  if (path === 'buoiHoc/timHocVienBu')
    return {
      data: {
        hocVien: [{ id: 9, hoTen: 'Học viên Mẫu 09', levelKey: 'tot' }],
        soBan: 2,
      },
    };
  if (path === 'buoiHoc/themHocVienBu') {
    visitors = [
      { id: 9, hoTen: 'Học viên Mẫu 09', soBuoiConLai: null, hocBu: true },
    ];
    return { data: { hocVienId: 9 } };
  }
  if (path === 'buoiHoc/noiDung/xem')
    return { data: { noiDung: {}, yThuc: [] } };
  // Skill 12 was taught and then hidden.
  if (path === 'buoiHoc/kyNang/xem')
    return { data: { danhSach: [{ kyNangId: 12, nhomId: null }] } };
  if (path === 'chuongTrinh/cay')
    return {
      data: {
        chuDe: [{ id: 1, ma: 'T01', ten: 'Chủ đề', trangThai: 'hoat_dong' }],
        kyNang: [
          {
            id: 11,
            chuDeId: 1,
            ma: 'T01-01',
            ten: 'Kỹ năng còn dạy',
            trangThai: 'hoat_dong',
          },
          {
            id: 12,
            chuDeId: 1,
            ma: 'T01-02',
            ten: 'Kỹ năng đã ẩn',
            trangThai: 'an',
          },
        ],
      },
    };
  if (path === 'buoiHoc/soanGhi')
    return {
      data: {
        buoiTruoc: { id: 4, ngay: '2027-01-03' },
        keHoachDay: 'Ôn chiếu hết',
        nhanXet: [
          { hocVienId: 7, ngay: '2027-01-03', nhanXet: 'Tiến bộ nhiều' },
        ],
      },
    };
  if (path === 'buoiHoc/luuTron')
    return saveFails
      ? new Response(null, { status: 500 })
      : {
          data: {
            buoiHocId: 5,
            danhSach: [{ hocVienId: 7, soBuoiConLai: 7 }],
          },
        };
  return new Response(null, { status: 404 });
});

const callsTo = (path: string) =>
  (api.mock.calls as [ApiCall][]).filter(([call]) => call.path === path);

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <HomNayCuaToiPage />
    </AuthenticationProvider>,
    {
      route: '/hom-nay',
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

const card = async (name: string) =>
  within(await screen.findByRole('listitem', { name }));
const draftKeys = () =>
  Object.keys(window.localStorage).filter((key) =>
    key.startsWith('nocoedu.diemDanhNhap.'),
  );

describe('the day of a coach on a phone', () => {
  beforeEach(() => {
    api.mockClear();
    window.localStorage.clear();
    saveFails = false;
    marksFail = false;
    savedMarks = [];
    visitors = [];
    sessions = [today()];
    userId = 'hlv-1';
    pointsOn = false;
    lich = {};
  });

  it('lists the forgotten sessions with the real total and the days ahead', async () => {
    const listed = {
      id: 3,
      lop: 'Lớp Mẫu 2',
      ngay: '2027-01-02',
      gioBatDau: '17:30',
      gioKetThuc: '19:00',
      vaiTro: 'chinh',
      trangThai: 'du_kien',
    };
    lich = {
      quen: { tong: 4, buoi: [listed] },
      sapToi: [{ ...listed, id: 9, ngay: '2027-01-12', trangThai: 'huy' }],
    };
    await render();
    const forgotten = within(
      await screen.findByRole('region', { name: 'Buổi quên điểm danh' }),
    );
    expect(forgotten.getByText('Buổi quên điểm danh (4)')).toBeTruthy();
    expect(forgotten.getByText(/Còn 3 buổi nữa/u)).toBeTruthy();
    expect(
      forgotten.getByRole('link', { name: 'Điểm danh' }).getAttribute('href'),
    ).toBe('/diem-danh?buoi=3');
    expect(screen.getByText('Lịch 14 ngày tới (1 buổi)')).toBeTruthy();
  });

  it('offers praise only when the branch has reward points on', async () => {
    await render();
    await card('Học viên Mẫu 01');
    await waitFor(() => expect(callsTo('diemThuong/buoi')).toHaveLength(1));
    expect(screen.queryByText('Khen trong buổi')).toBeNull();
  });

  it('sends a praise for the chosen student', async () => {
    pointsOn = true;
    const user = userEvent.setup();
    await render();
    await user.click(await screen.findByText('Khen trong buổi'));
    await user.selectOptions(screen.getByLabelText('Học viên'), '7');
    await user.selectOptions(screen.getByLabelText('Số điểm'), '2');
    await user.click(screen.getByRole('button', { name: 'Khen' }));
    await waitFor(() => expect(callsTo('diemThuong/khen')).toHaveLength(1));
    // Saving the register is a different thing: a praise writes no attendance.
    expect(callsTo('buoiHoc/luuTron')).toHaveLength(0);
  });

  it('opens the only session, saves everything with one button and shows the work of the month without money', async () => {
    await render();
    const second = await card('Học viên Mẫu 02');
    await userEvent.click(second.getByRole('button', { name: 'Vắng có phép' }));
    await userEvent.click(
      (await card('Học viên Mẫu 01')).getByRole('button', {
        name: 'Thêm nhận xét',
      }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Nhận xét ngắn' }),
      'Tập trung tốt',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));

    await screen.findByText('Đã lưu buổi');
    expect(callsTo('buoiHoc/luuTron')).toHaveLength(1);
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toEqual({
      buoiHocId: 5,
      danhSach: [
        {
          hocVienId: 7,
          trangThai: 'co_mat',
          daLamBtvn: false,
          nhanXet: 'Tập trung tốt',
        },
        {
          hocVienId: 8,
          trangThai: 'vang_co_phep',
          daLamBtvn: false,
          nhanXet: null,
        },
      ],
    });
    const work = within(screen.getByRole('region', { name: 'Công tháng này' }));
    expect(work.getByText('8')).toBeInTheDocument();
    expect(work.getByText('2')).toBeInTheDocument();
    expect(screen.queryByText(/999/u)).not.toBeInTheDocument();
    // E-08: how the sessions add up, without any amount.
    expect(
      work.getByText(
        '8 buổi theo lịch các lớp phụ trách − 1 buổi hoãn hoặc hủy + 2 buổi trợ giảng = 9 buổi tính công',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/777/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/mức hồ sơ/u)).not.toBeInTheDocument();
  });

  it('keeps only the attendance on the device while it is unsaved, never a remark, and removes it once saved', async () => {
    saveFails = true;
    const first = await render();
    await userEvent.click(
      (await card('Học viên Mẫu 02')).getByRole('button', {
        name: 'Vắng không phép',
      }),
    );
    await userEvent.click(
      (await card('Học viên Mẫu 01')).getByRole('button', {
        name: 'Thêm nhận xét',
      }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Nhận xét ngắn' }),
      'Lời nhận xét riêng',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await screen.findByRole('alert');

    expect(draftKeys()).toEqual(['nocoedu.diemDanhNhap.v2.hlv-1.5']);
    const stored =
      window.localStorage.getItem('nocoedu.diemDanhNhap.v2.hlv-1.5') ?? '';
    expect(stored).toContain('vang_khong_phep');
    expect(stored).not.toContain('Lời nhận xét');
    expect(stored).not.toContain('Học viên');
    first.unmount();

    // Another coach signed in on the same phone does not get these taps.
    userId = 'hlv-2';
    const other = await render();
    expect(
      (await card('Học viên Mẫu 02')).getByRole('button', {
        name: 'Có mặt',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    other.unmount();
    userId = 'hlv-1';

    // Opened again: the attendance comes back, and saving removes the draft.
    saveFails = false;
    await render();
    await waitFor(async () =>
      expect(
        (await card('Học viên Mẫu 02')).getByRole('button', {
          name: 'Vắng không phép',
        }),
      ).toHaveAttribute('aria-pressed', 'true'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await screen.findByText('Đã lưu buổi');
    expect(draftKeys()).toEqual([]);
  });

  it('fills the plan from the previous session and shows the latest remark as a hint', async () => {
    await render();
    await card('Học viên Mẫu 01');
    await userEvent.click(screen.getByRole('button', { name: 'Soạn nhanh' }));
    expect(await screen.findByText(/Tiến bộ nhiều/u)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toMatchObject({
      noiDung: { keHoachDay: 'Ôn chiếu hết' },
    });
  });

  it('does not send back a skill that was hidden after it was chosen', async () => {
    sessions = [today({ chonKyNang: true })];
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Nội dung buổi học' }),
    );
    await userEvent.click(
      await screen.findByRole('checkbox', { name: /Kỹ năng còn dạy/u }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toMatchObject({
      kyNang: [{ nhomId: null, kyNangIds: [11] }],
    });
  });

  it('offers no register for a session that was called off', async () => {
    sessions = [today({ trangThai: 'huy' })];
    await render();
    expect(await screen.findByText('Đã hủy')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lưu buổi' }),
    ).not.toBeInTheDocument();
    expect(callsTo('buoiHoc/danhSachDiemDanh')).toHaveLength(0);
  });

  it('adds a make-up student found by name and saves them as a make-up, keeping what was typed', async () => {
    await render();
    const second = await card('Học viên Mẫu 02');
    await userEvent.click(second.getByRole('button', { name: 'Vắng có phép' }));
    await userEvent.click(
      screen.getByRole('button', { name: 'Thêm em học bù' }),
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Gõ ít nhất 2 chữ của tên em' }),
      'Mẫu 09',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Tìm' }));
    // E-02 PR2: students busy at that time are not offered, only counted.
    expect(
      await screen.findByText('2 em không hiện vì đang có buổi khác lúc đó.'),
    ).toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole('button', { name: /Học viên Mẫu 09/u }),
    );

    const visitor = await card('Học viên Mẫu 09');
    expect(visitor.getByText('Em học bù')).toBeInTheDocument();
    expect(
      visitor.getByRole('button', { name: 'Học bù', pressed: true }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toMatchObject({
      danhSach: [
        { hocVienId: 7, trangThai: 'co_mat' },
        { hocVienId: 8, trangThai: 'vang_co_phep' },
        { hocVienId: 9, trangThai: 'hoc_bu' },
      ],
    });
  });

  it('fills in leave for a notice in time, and makes the coach decide a late one', async () => {
    visitors = [
      { id: 9, hoTen: 'Học viên Mẫu 09', soBuoiConLai: 4, baoNghi: 'dung_han' },
      { id: 10, hoTen: 'Học viên Mẫu 10', soBuoiConLai: 4, baoNghi: 'muon' },
    ];
    await render();
    const inTime = await card('Học viên Mẫu 09');
    expect(inTime.getByText('Đã báo nghỉ')).toBeInTheDocument();
    expect(
      inTime.getByRole('button', { name: 'Vắng có phép', pressed: true }),
    ).toBeInTheDocument();
    const late = await card('Học viên Mẫu 10');
    expect(late.getByText('Báo muộn')).toBeInTheDocument();
    expect(late.getByText('Chưa chấm')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: /Có mặt các em còn lại/u }),
    );
    expect(late.getByText('Chưa chấm')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Có em báo nghỉ muộn chưa được chấm',
    );
    expect(callsTo('buoiHoc/luuTron')).toHaveLength(0);

    // The child came after all.
    await userEvent.click(late.getByRole('button', { name: 'Có mặt' }));
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toMatchObject({
      danhSach: [
        { hocVienId: 7, trangThai: 'co_mat' },
        { hocVienId: 8, trangThai: 'co_mat' },
        { hocVienId: 9, trangThai: 'vang_co_phep' },
        { hocVienId: 10, trangThai: 'co_mat' },
      ],
    });
  });

  it('shows the line of a student on hold without letting it change, and does not send it', async () => {
    savedMarks = [{ hocVienId: 9, trangThai: 'co_mat', daLamBtvn: false }];
    visitors = [
      { id: 9, hoTen: 'Học viên Mẫu 09', soBuoiConLai: 4, chiDoc: true },
    ];
    await render();
    const held = await card('Học viên Mẫu 09');
    expect(held.getByText('Đang bảo lưu, chỉ xem')).toBeInTheDocument();
    expect(held.getByRole('button', { name: 'Vắng có phép' })).toBeDisabled();
    await userEvent.click(
      (await card('Học viên Mẫu 01')).getByRole('button', { name: 'Có mặt' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    const sent = callsTo('buoiHoc/luuTron')[0]?.[0].json as {
      danhSach: { hocVienId: number }[];
    };
    expect(sent.danhSach.map((row) => row.hocVienId)).toEqual([7]);
  });

  it('leaves a child without a line of a saved register unmarked, and does not send them', async () => {
    // Child 8 joined the class after this register was saved.
    savedMarks = [{ hocVienId: 7, trangThai: 'co_mat', daLamBtvn: false }];
    await render();
    const second = await card('Học viên Mẫu 02');
    expect(second.getByText('Chưa chấm')).toBeInTheDocument();
    expect(second.getByRole('button', { name: 'Có mặt' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('Đã chấm 1/2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toMatchObject({
      danhSach: [{ hocVienId: 7, trangThai: 'co_mat' }],
    });
  });

  it('marks only the children still unmarked as present, never over an absence', async () => {
    savedMarks = [
      { hocVienId: 7, trangThai: 'vang_co_phep', daLamBtvn: false },
    ];
    await render();
    await card('Học viên Mẫu 02');
    await userEvent.click(
      screen.getByRole('button', { name: /Có mặt các em còn lại/u }),
    );
    expect(screen.getByText('Đã chấm 2/2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu buổi' }));
    await waitFor(() => expect(callsTo('buoiHoc/luuTron')).toHaveLength(1));
    expect(callsTo('buoiHoc/luuTron')[0]?.[0].json).toMatchObject({
      danhSach: [
        { hocVienId: 7, trangThai: 'vang_co_phep' },
        { hocVienId: 8, trangThai: 'co_mat' },
      ],
    });
  });

  it('offers no save when the saved marks could not be read', async () => {
    marksFail = true;
    await render();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lưu buổi' }),
    ).not.toBeInTheDocument();
  });
});
