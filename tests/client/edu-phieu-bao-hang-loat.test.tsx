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
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import { BulkNoticeDialog } from '../../client/pages/edu/phieu-bao-hang-loat.js';
import type { Profile } from '../../client/pages/edu/hoc-vien-chi-tiet/types.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// jsdom draws no picture: the browser side is replaced, the dialog is real.
vi.mock(
  '../../client/pages/edu/hoc-vien-chi-tiet/phieu-bao/image.js',
  async (original) => ({
    ...(await original<
      typeof import('../../client/pages/edu/hoc-vien-chi-tiet/phieu-bao/image.js')
    >()),
    renderPng: () => Promise.resolve(new Blob(['png'], { type: 'image/png' })),
  }),
);

const profileOf = (id: number, name: string): Profile => ({
  hocVien: {
    id,
    ma: `HS0000${id}`,
    hoTen: name,
    levelKey: 'ma',
    trangThai: 'dang_hoc',
    lopId: 3,
    lopTen: 'Lớp Mẫu 3',
    nhomId: null,
    nhomTen: null,
    coSoId: 1,
    coSoTen: 'Cơ sở Mẫu 1',
  },
  phuHuynhChinh: null,
  tongHop: {
    soBuoiConLai: 0,
    dai: 'sap_het',
    canThu: true,
    tongSoBuoiDaMua: 2,
    tongSoBuoiDaHoc: 2,
    vuotSoDu: 0,
    tongTienHocPhi: 300000,
    tongDaThanhToan: 300000,
    tongConNoHocPhi: 0,
    tienSachDaPhat: null,
    tienSachDaNop: null,
    quySach: null,
    congNoSach: null,
  },
  hocPhi: {
    cacKy: [
      {
        kySo: 1,
        goiHocId: 100 + id,
        loai: 'mua' as const,
        trangThaiGoi: 'hieu_luc',
        ngayMua: '2026-01-20',
        soBuoi: 2,
        donGia: 150000,
        thanhTien: 300000,
        daThanhToan: 300000,
        conNo: 0,
        daDung: 2,
        conLai: 0,
        tienDo: 100,
      },
    ],
  },
  buoiHoc: ['2026-01-24', '2026-01-31'].map((ngay, index) => ({
    diemDanhId: id * 10 + index,
    buoiHocId: id * 10 + index,
    stt: index + 1,
    ngay,
    gioBatDau: '18:00',
    gioKetThuc: '19:30',
    lopId: 3,
    lopTen: 'Lớp Mẫu 3',
    trangThai: 'co_mat',
    daLamBtvn: false,
    yThucDiem: null,
    nhanXet: '',
    soBuoiDaTru: 1,
    kySo: 1,
    vuotSoDu: false,
  })),
  kienThuc: null,
  sach: null,
});

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'hocVien/hoSo360') {
    const id = (json as { hocVienId: number }).hocVienId;
    // Student 9 has no file the caller may read.
    if (id === 9) return new Response(null, { status: 404 });
    return { data: profileOf(id, `Học viên Mẫu ${id}`) };
  }
  if (path === 'phieuBao/ghiHangLoat') return { data: { moi: 2, daCo: 0 } };
  return new Response(null, { status: 404 });
});
const callsTo = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

const onClose = vi.fn();
const onChanged = vi.fn();
const writeText = vi.fn(async (_text: string) => {});

async function render(
  students: readonly { id: number; hoTen: string }[],
): Promise<void> {
  await renderWithApp(
    <AuthenticationProvider>
      <BulkNoticeDialog
        students={students}
        onClose={onClose}
        onChanged={onChanged}
      />
    </AuthenticationProvider>,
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

const STUDENTS = [
  { id: 1, hoTen: 'Học viên Mẫu 1' },
  { id: 2, hoTen: 'Học viên Mẫu 2' },
];

describe('bulk notices', () => {
  beforeEach(() => {
    api.mockClear();
    onClose.mockClear();
    onChanged.mockClear();
    writeText.mockClear();
    permissions = { unrestricted: true, permissions: [] };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    URL.createObjectURL = vi.fn(() => 'blob:phieu-bao');
    URL.revokeObjectURL = vi.fn();
  });

  it('makes a notice for each selected student and marks them all in one request', async () => {
    await render(STUDENTS);
    const mark = await screen.findByRole('button', {
      name: 'Đánh dấu đã báo (2)',
    });
    await waitFor(() => expect(mark).toBeEnabled());
    expect(callsTo('hocVien/hoSo360')).toHaveLength(2);
    await userEvent.click(mark);
    expect(
      await screen.findByText(
        'Đã đánh dấu 2 học viên; 0 học viên đã được đánh dấu hôm nay từ trước.',
      ),
    ).toBeInTheDocument();
    // One request carries every term: the package of the term each student is on.
    expect(callsTo('phieuBao/ghiHangLoat')).toHaveLength(1);
    expect(callsTo('phieuBao/ghiHangLoat')[0]?.json).toEqual({
      muc: [
        { hocVienId: 1, goiHocId: 101 },
        { hocVienId: 2, goiHocId: 102 },
      ],
    });
    // Closing after a mark tells the list to read again.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(onClose).toHaveBeenCalled();
  });

  it('copies the message of one child', async () => {
    await render(STUDENTS);
    const copies = await screen.findAllByRole('button', {
      name: 'Chép lời nhắn',
    });
    expect(copies).toHaveLength(2);
    await userEvent.click(copies[1]!);
    expect(
      await screen.findByText('Đã chép lời nhắn của Học viên Mẫu 2.'),
    ).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain('Học viên Mẫu 2');
  });

  it('leaves a student whose file cannot be read out of the marks', async () => {
    await render([...STUDENTS, { id: 9, hoTen: 'Học viên Mẫu 9' }]);
    const mark = await screen.findByRole('button', {
      name: 'Đánh dấu đã báo (2)',
    });
    await waitFor(() => expect(mark).toBeEnabled());
    expect(
      await screen.findByText(/Không làm được phiếu cho học viên này/u),
    ).toBeInTheDocument();
    await userEvent.click(mark);
    await waitFor(() =>
      expect(callsTo('phieuBao/ghiHangLoat')[0]?.json).toEqual({
        muc: [
          { hocVienId: 1, goiHocId: 101 },
          { hocVienId: 2, goiHocId: 102 },
        ],
      }),
    );
  });
});
