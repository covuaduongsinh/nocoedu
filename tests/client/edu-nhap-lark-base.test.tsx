import { gzipSync } from 'node:zlib';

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
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import DiemDanhPage from '../../client/pages/edu/diem-danh/index.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));

const previewResponse = {
  baseTen: 'CLB Mẫu',
  bangTen: '2026 Nhận xét mỗi buổi',
  capNhatDongLark: false,
  tongKet: {
    tongDong: 3,
    moi: 2,
    capNhat: 0,
    boQua: 1,
    loi: 0,
    buoiMoi: 1,
    soHocVienDoiSoDu: 2,
  },
  cacDong: [
    {
      recordId: 'recAtt1',
      phanLoai: 'moi',
      maLoi: null,
      lyDoBoQua: null,
      ngay: '2026-12-10',
      lopId: 1,
      lopMa: 'L1',
      lopTen: 'KL - T35',
      lopTenNguon: 'KL - T35',
      hocVienId: 11,
      hocVienMa: 'HS00011',
      hocVienTen: 'Học viên Mẫu 01',
      hocVienTenNguon: 'Học viên Mẫu 01',
      buoiHocId: null,
      buoiMoi: true,
      trangThai: 'co_mat',
      daLamBtvn: true,
      daLamBtvnTrong: false,
      yThucDiem: 9,
      nhanXet: 'Tập trung tốt',
      soBuoiTruHienTai: 0,
      soBuoiTruMoi: 1,
      thayDoiSoBuoi: -1,
      khacBiet: [],
    },
    {
      recordId: 'recAtt2',
      phanLoai: 'moi',
      maLoi: null,
      lyDoBoQua: null,
      ngay: '2026-12-10',
      lopId: 1,
      lopMa: 'L1',
      lopTen: 'KL - T35',
      lopTenNguon: 'KL - T35',
      hocVienId: 12,
      hocVienMa: 'HS00012',
      hocVienTen: 'Học viên Mẫu 02',
      hocVienTenNguon: 'Học viên Mẫu 02',
      buoiHocId: null,
      buoiMoi: true,
      trangThai: 'co_mat',
      daLamBtvn: false,
      daLamBtvnTrong: false,
      yThucDiem: 8,
      nhanXet: null,
      soBuoiTruHienTai: 0,
      soBuoiTruMoi: 1,
      thayDoiSoBuoi: -1,
      khacBiet: [],
    },
    {
      recordId: 'recSkip1',
      phanLoai: 'bo_qua',
      maLoi: null,
      lyDoBoQua: 'MANUAL_ATTENDANCE_PROTECTED',
      ngay: '2026-12-10',
      lopId: 1,
      lopMa: 'L1',
      lopTen: 'KL - T35',
      lopTenNguon: 'KL - T35',
      hocVienId: 13,
      hocVienMa: 'HS00013',
      hocVienTen: 'Học viên Mẫu 03',
      hocVienTenNguon: 'Học viên Mẫu 03',
      buoiHocId: 5,
      buoiMoi: false,
      trangThai: 'co_mat',
      daLamBtvn: false,
      daLamBtvnTrong: false,
      yThucDiem: null,
      nhanXet: null,
      soBuoiTruHienTai: 1,
      soBuoiTruMoi: 1,
      thayDoiSoBuoi: 0,
      khacBiet: [],
    },
  ],
  tacDongSoDu: [
    {
      hocVienId: 11,
      ma: 'HS00011',
      hoTen: 'Học viên Mẫu 01',
      lopTen: 'KL - T35',
      soBuoiTruoc: 4,
      thayDoi: -1,
      soBuoiSau: 3,
      canhBao: 'binh_thuong',
    },
    {
      hocVienId: 12,
      ma: 'HS00012',
      hoTen: 'Học viên Mẫu 02',
      lopTen: 'KL - T35',
      soBuoiTruoc: 1,
      thayDoi: -1,
      soBuoiSau: 0,
      canhBao: 'sap_het',
    },
  ],
};

const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions') {
    return { data: permissions };
  }
  if (path === 'diemDanh/nhapLarkBase/xemTruoc') {
    return { data: previewResponse };
  }
  if (path === 'diemDanh/nhapLarkBase/xacNhan') {
    return {
      data: {
        buoiDaTao: 1,
        diemDanhMoi: 1,
        diemDanhCapNhat: 0,
        boQua: 2,
        loi: 0,
        hocVienDoiSoDu: 1,
        tuNgay: '2026-12-10',
        denNgay: '2026-12-10',
      },
    };
  }
  if (path === 'buoiHoc/findMany') return { data: [] };
  if (path === 'buoiHoc/count') return { data: 0 };
  if (path === 'lop/findMany') return { data: [] };
  if (path === 'coSo/findMany') return { data: [] };
  if (path === 'lichNghi/danhSach') return { data: [] };
  return new Response(null, { status: 404 });
});

function makeBaseFile(): File {
  const snapshot = {
    '0': {
      schema: {
        base: { name: 'CLB Mẫu', token: 'B1', timezone: 'Asia/Bangkok' },
        tableMap: {
          tblLop: { id: 'tblLop', name: 'LopHoc' },
          tblHv: { id: 'tblHv', name: 'HocVien' },
          tblNx2026: { id: 'tblNx2026', name: '2026 Nhận xét mỗi buổi' },
        },
        data: {
          table: {
            meta: { id: 'tblLop', name: '' },
            primaryKey: 'fldLopTen',
            fieldMap: { fldLopTen: { name: 'Tên lớp', type: 1 } },
          },
          recordMap: {
            recLop1: {
              fldLopTen: { value: [{ type: 'text', text: 'KL - T35' }] },
            },
          },
        },
      },
    },
    '1': {
      schema: {
        base: { name: 'CLB Mẫu', token: 'B1', timezone: 'Asia/Bangkok' },
        tableMap: {
          tblLop: { id: 'tblLop', name: 'LopHoc' },
          tblHv: { id: 'tblHv', name: 'HocVien' },
          tblNx2026: { id: 'tblNx2026', name: '2026 Nhận xét mỗi buổi' },
        },
        data: {
          table: {
            meta: { id: 'tblHv', name: '' },
            primaryKey: 'fldHvTen',
            fieldMap: { fldHvTen: { name: 'Học viên', type: 1 } },
          },
          recordMap: {
            recHv1: {
              fldHvTen: { value: [{ type: 'text', text: 'Học viên Mẫu 01' }] },
            },
            recHv2: {
              fldHvTen: { value: [{ type: 'text', text: 'Học viên Mẫu 02' }] },
            },
          },
        },
      },
    },
    '2': {
      schema: {
        base: { name: 'CLB Mẫu', token: 'B1', timezone: 'Asia/Bangkok' },
        tableMap: {
          tblLop: { id: 'tblLop', name: 'LopHoc' },
          tblHv: { id: 'tblHv', name: 'HocVien' },
          tblNx2026: { id: 'tblNx2026', name: '2026 Nhận xét mỗi buổi' },
        },
        data: {
          table: {
            meta: { id: 'tblNx2026', name: '' },
            primaryKey: 'fldNgay',
            fieldMap: {
              fldNgay: { name: 'Ngày học', type: 1 },
              fldHs: {
                name: 'Tên HS',
                type: 18,
                property: { tableId: 'tblHv' },
              },
              fldLop: {
                name: 'Lớp',
                type: 18,
                property: { tableId: 'tblLop' },
              },
              fldCoMat: { name: 'có mặt', type: 2 },
            },
          },
          recordMap: {
            recAtt1: {
              fldNgay: { value: [{ type: 'text', text: '10/12/2026' }] },
              fldHs: { value: ['recHv1'] },
              fldLop: { value: ['recLop1'] },
              fldCoMat: { value: 1 },
            },
            recAtt2: {
              fldNgay: { value: [{ type: 'text', text: '10/12/2026' }] },
              fldHs: { value: ['recHv2'] },
              fldLop: { value: ['recLop1'] },
              fldCoMat: { value: 1 },
            },
          },
        },
      },
    },
  };
  const payload = JSON.stringify({
    gzipSnapshot: gzipSync(Buffer.from(JSON.stringify(snapshot))).toString(
      'base64',
    ),
  });
  return new File([payload], 'clb-mau.base', { type: 'application/json' });
}

async function render(route = '/diem-danh?tab=nhap-lark') {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/diem-danh' element={<DiemDanhPage />} />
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

describe('Lark Base attendance import tab', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: true, permissions: [] };
  });

  it('hides the Lark Base import tab when the user lacks import permission', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.diemDanh' },
          actions: ['view', 'record'],
        },
      ],
    };
    await render('/diem-danh?tab=nhap-lark');
    await waitFor(() => {
      expect(
        screen.getByRole('tab', { name: 'Điểm danh' }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('tab', { name: 'Nhập từ Lark Base' }),
    ).not.toBeInTheDocument();
  });

  it('reads .base file, previews matches, updates live selection & balance impact, and commits', async () => {
    const user = userEvent.setup();
    await render('/diem-danh?tab=nhap-lark');

    expect(
      await screen.findByRole('tab', { name: 'Nhập từ Lark Base' }),
    ).toBeInTheDocument();

    const fileInput = screen.getByLabelText('Chọn file .base');
    fireEvent.change(fileInput, { target: { files: [makeBaseFile()] } });

    expect(await screen.findByText('CLB Mẫu')).toBeInTheDocument();
    expect(screen.getByText(/Đang chọn 2 dòng điểm danh/)).toBeInTheDocument();

    // Preview
    await user.click(
      screen.getByRole('button', { name: /Xem trước đối chiếu/ }),
    );

    expect(
      await screen.findByText(/Đã chọn 2 dòng để nhập/),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Học viên Mẫu 01').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Học viên Mẫu 02').length).toBeGreaterThan(0);

    // Uncheck Học viên Mẫu 02 -> selection drops from 2 to 1
    const checkboxes = screen.getAllByRole('checkbox', {
      name: 'Học viên Mẫu 02',
    });
    await user.click(checkboxes[0]!);
    expect(screen.getByText(/Đã chọn 1 dòng để nhập/)).toBeInTheDocument();

    // Switch to Balance Impact tab: only Học viên Mẫu 01 remains affected
    await user.click(screen.getByRole('tab', { name: /Tác động số dư \(1\)/ }));
    expect(screen.getAllByText('HS00011').length).toBeGreaterThan(0);

    // Switch to Skipped tab: shows manual protection explanation
    await user.click(screen.getByRole('tab', { name: /Bỏ qua \(1\)/ }));
    expect(
      screen.getAllByText(/HLV đã chấm trực tiếp trên NocoEdu/).length,
    ).toBeGreaterThan(0);

    // Confirm import
    await user.click(
      screen.getByRole('button', { name: /Xác nhận nhập vào NocoEdu/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Bắt đầu nhập ngay' }));

    expect(
      await screen.findByText('Nhập điểm danh từ Lark Base thành công'),
    ).toBeInTheDocument();

    const commitCall = api.mock.calls.find(
      ([req]) => req.path === 'diemDanh/nhapLarkBase/xacNhan',
    );
    expect(commitCall).toBeDefined();
    expect(
      (commitCall?.[0].json as { selectedRecordIds?: string[] })
        ?.selectedRecordIds,
    ).toEqual(['recAtt1']);
  });
});
