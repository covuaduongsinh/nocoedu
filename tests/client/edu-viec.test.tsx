import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ViecPage, { type Task } from '../../client/pages/edu/viec.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// The club's to-do list (E-01). Every name is made up.
const task = (patch: Partial<Task>): Task => ({
  id: 1,
  noiDung: 'Nhắc gửi bảng thù lao',
  coSoId: null,
  trangThai: 'mo',
  hanXuLy: null,
  hocVienId: null,
  lopId: null,
  ngayTao: '2027-01-05',
  ngayXong: null,
  lyDoXong: null,
  tenNguoiTao: 'Quản trị Mẫu',
  tenNguoiDuocGiao: 'HLV Mẫu',
  tenNguoiXong: null,
  hetHan: false,
  quaHan: false,
  cuaToi: true,
  ...patch,
});

let rows: Task[] = [];
let canAssign = false;
const api = vi.fn(({ path }: ApiCall) => {
  if (path === 'viec/danhSach')
    return {
      data: {
        rows,
        tong: rows.length,
        dem: { chua_xong: 1, da_xong: 2, tat_ca: 5, het_han: 1 },
      },
    };
  if (path === 'viec/nguoiNhan')
    return {
      data: {
        giaoChoNguoiKhac: canAssign,
        nguoi: [
          { id: 'u-me', ten: 'HLV Mẫu', laToi: true },
          ...(canAssign
            ? [{ id: 'u-2', ten: 'Kế toán Mẫu', laToi: false }]
            : []),
        ],
      },
    };
  if (path === 'viec/tao') return { data: { id: 9 } };
  if (path === 'viec/xong' || path === 'viec/moLai') return { data: { id: 1 } };
  return new Response(null, { status: 404 });
});
const calls = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

const render = (route = '/viec') =>
  renderWithApp(
    <Routes>
      <Route path='/viec' element={<ViecPage />} />
    </Routes>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(api),
    },
  );

describe('the to-do list page', () => {
  beforeEach(() => {
    api.mockClear();
    rows = [];
    canAssign = false;
  });

  it('shows the open tasks first, with the counts of every filter, and switches filters', async () => {
    rows = [
      task({ id: 1, quaHan: true, hanXuLy: '2027-01-06', hocVienId: 7 }),
      task({ id: 2, noiDung: 'Việc cũ', hetHan: true }),
    ];
    await render();
    expect(
      await screen.findByText('Nhắc gửi bảng thù lao'),
    ).toBeInTheDocument();
    expect(screen.getByText('Quá hạn')).toBeInTheDocument();
    expect(screen.getByText('Hết hạn xử lý')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Học viên #7' })).toHaveAttribute(
      'href',
      '/hoc-vien/7',
    );
    expect(screen.getByRole('tab', { name: 'Chưa xong (1)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(calls('viec/danhSach')[0]?.json).toMatchObject({ loc: 'chua_xong' });

    await userEvent.click(screen.getByRole('tab', { name: 'Tất cả (5)' }));
    await waitFor(() =>
      expect(calls('viec/danhSach').at(-1)?.json).toMatchObject({
        loc: 'tat_ca',
      }),
    );
  });

  it('marks a task done with a short reason and opens a done one again', async () => {
    rows = [
      task({ id: 1 }),
      task({
        id: 2,
        noiDung: 'Đã gọi nhà B',
        trangThai: 'xong',
        ngayXong: '2027-01-06',
        tenNguoiXong: 'HLV Mẫu',
        lyDoXong: 'ghi nhầm',
      }),
    ];
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Đánh dấu xong' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText('Lý do (không bắt buộc)'),
      'ghi nhầm',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Đánh dấu xong' }),
    );
    await waitFor(() =>
      expect(calls('viec/xong')[0]?.json).toEqual({ id: 1, lyDo: 'ghi nhầm' }),
    );

    expect(screen.getByText(/Lý do: ghi nhầm/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mở lại' }));
    await waitFor(() =>
      expect(calls('viec/moLai')[0]?.json).toEqual({ id: 2 }),
    );
  });

  it('a coach makes a task for themself; somebody who may assign picks the person', async () => {
    await render('/viec?hocVienId=7');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Thêm việc' }),
    );
    let dialog = await screen.findByRole('dialog');
    await waitFor(() => expect(calls('viec/nguoiNhan')).toHaveLength(1));
    expect(within(dialog).queryByLabelText('Giao cho')).toBeNull();
    expect(within(dialog).getByText('Gắn với học viên #7')).toBeInTheDocument();
    await userEvent.type(
      within(dialog).getByLabelText('Nội dung'),
      'Soạn đề kiểm tra',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(calls('viec/tao')[0]?.json).toEqual({
        noiDung: 'Soạn đề kiểm tra',
        nguoiDuocGiaoId: 'u-me',
        coSoId: null,
        hanXuLy: null,
        lopId: null,
        hocVienId: 7,
      }),
    );

    canAssign = true;
    await userEvent.click(screen.getByRole('button', { name: 'Thêm việc' }));
    dialog = await screen.findByRole('dialog');
    const person = await within(dialog).findByLabelText('Giao cho');
    await userEvent.selectOptions(person, 'u-2');
    await userEvent.type(
      within(dialog).getByLabelText('Nội dung'),
      'Gọi nhà A',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(calls('viec/tao')[1]?.json).toMatchObject({
        noiDung: 'Gọi nhà A',
        nguoiDuocGiaoId: 'u-2',
      }),
    );
  });
});

describe('the tasks of an admissions contact (G1)', () => {
  beforeEach(() => {
    api.mockClear();
    rows = [];
    canAssign = false;
  });

  it('links a task to its contact and lists only that contact when the address names it', async () => {
    rows = [task({ id: 1, lienHeId: 5, tenLienHe: 'Phụ huynh Mẫu 01' })];
    await render('/viec?lienHeId=5');
    expect(
      await screen.findByRole('link', { name: 'Liên hệ: Phụ huynh Mẫu 01' }),
    ).toHaveAttribute('href', '/tuyen-sinh?lienHe=5');
    expect(
      screen.getByText('Đang xem việc của một liên hệ tuyển sinh.'),
    ).toBeInTheDocument();
    expect(calls('viec/danhSach')[0]?.json).toMatchObject({ lienHeId: 5 });
  });

  it('makes a task about the contact', async () => {
    await render('/viec?lienHeId=5');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Thêm việc' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByLabelText('Nội dung'),
      'Gọi lại hẹn học thử',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(calls('viec/tao')[0]?.json).toMatchObject({
        noiDung: 'Gọi lại hẹn học thử',
        lienHeId: 5,
      }),
    );
  });

  it('shows no link for a task whose contact the caller may not read', async () => {
    rows = [task({ id: 1, lienHeId: null, tenLienHe: null })];
    await render();
    await screen.findByText('Nhắc gửi bảng thù lao');
    expect(screen.queryByRole('link', { name: /Liên hệ:/ })).toBeNull();
  });
});
