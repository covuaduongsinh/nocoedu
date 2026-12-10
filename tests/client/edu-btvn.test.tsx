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

import HomeworkLinkPage from '../../client/pages/bt.js';
import BaiTapCoPage from '../../client/pages/edu/bai-tap-co/index.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

/**
 * Homework by link on the client (D3-06): the student's public page `/bt#<token>` and the coach's tab in the library.
 * Every name is made up.
 */
const TOKEN = 'A'.repeat(43);
const MATE = '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1';

const failure = (status: number, reason: string) =>
  Response.json({ error: { status: 'X', reason, message: 'no' } }, { status });

const exercise = {
  so: 0,
  ten: 'Chiếu hết hàng cuối',
  goiY: null,
  nguoiGiai: 'white',
  soNuocCanTim: 1,
  nuocMoDau: null,
  fen: MATE,
  buoc: 0,
  trangThai: 'dang_lam',
  soLanSai: 0,
};

let opened: Response | object;
let moveAnswer: Response | object;
const publicApi = vi.fn(({ path }: ApiCall) => {
  if (path === 'btvnCongKhai/mo') return opened;
  if (path === 'btvnCongKhai/nuoc') return moveAnswer;
  if (path === 'btvnCongKhai/xemLoiGiai')
    return {
      data: {
        trangThai: 'xem_loi_giai',
        nuoc: [{ from: 'a1', to: 'a8', fen: '6k1/...', san: 'Ra8#' }],
      },
    };
  return new Response(null, { status: 404 });
});
const getSession = vi.fn(async () => ({ data: null }));

async function renderPublic(route = `/bt#${TOKEN}`) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/' element={<p>Trang gốc</p>} />
        <Route path='/bt' element={<HomeworkLinkPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(publicApi),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
      },
    },
  );
}

const publicCalls = (path: string) =>
  publicApi.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === path);

describe('the public homework page', () => {
  beforeEach(() => {
    publicApi.mockClear();
    opened = {
      data: {
        ten: 'BTVN tuần Mẫu',
        hanNop: null,
        choXemLoiGiai: true,
        baiTap: [exercise],
      },
    };
  });

  it('goes where an unknown address goes while the server has no such paths (switched off)', async () => {
    opened = failure(404, 'ROUTE_NOT_FOUND');
    await renderPublic();
    expect(await screen.findByText('Trang gốc')).toBeInTheDocument();
  });

  it('says a wrong, expired or revoked link is no longer usable, and sends the token only in the body', async () => {
    opened = failure(404, 'EDU_BTVN_LINK_UNAVAILABLE');
    await renderPublic();
    expect(
      await screen.findByText(/Link này không còn dùng được/u),
    ).toBeInTheDocument();
    const [call] = publicCalls('btvnCongKhai/mo');
    expect(call?.method).toBe('POST');
    expect(call?.json).toEqual({ token: TOKEN });
    expect(call?.path).not.toContain(TOKEN);
  });

  it('asks for patience when too many tries were made', async () => {
    opened = failure(429, 'EDU_BTVN_RATE_LIMITED');
    await renderPublic();
    expect(await screen.findByText(/thử lại sau ít phút/u)).toBeInTheDocument();
  });

  it('sends a move with the step the page holds, and shows what the server judged', async () => {
    moveAnswer = {
      data: { ketQua: 'dung', buoc: 1, soLanSai: 0, xong: true, fen: MATE },
    };
    const user = userEvent.setup();
    await renderPublic();
    expect(await screen.findByText('BTVN tuần Mẫu')).toBeInTheDocument();
    expect(screen.getByText('Trắng đi, tìm 1 nước')).toBeInTheDocument();
    // No solution is offered before a wrong try.
    expect(screen.queryByRole('button', { name: 'Xem lời giải' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'a1: Xe trắng' }));
    await user.click(screen.getByRole('button', { name: 'a8' }));
    await waitFor(() =>
      expect(publicCalls('btvnCongKhai/nuoc')[0]?.json).toEqual({
        token: TOKEN,
        bai: 0,
        buoc: 0,
        nuoc: 'a1a8',
      }),
    );
    expect(
      await screen.findByText('Giỏi lắm, đã giải xong bài này!'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Đã giải 1\/1 bài/u)).toBeInTheDocument();
  });

  it('stops the exercise when the server closes it after too many wrong tries', async () => {
    moveAnswer = {
      data: {
        ketQua: 'sai',
        buoc: 0,
        soLanSai: 10,
        trangThai: 'xem_loi_giai',
        fen: MATE,
      },
    };
    const user = userEvent.setup();
    await renderPublic();
    await screen.findByText('BTVN tuần Mẫu');
    await user.click(screen.getByRole('button', { name: 'a1: Xe trắng' }));
    await user.click(screen.getByRole('button', { name: 'a2' }));
    expect(await screen.findByText(/bài dừng lại/u)).toBeInTheDocument();
    // The board takes no more moves.
    expect(screen.queryByRole('button', { name: 'a1: Xe trắng' })).toBeNull();
  });

  it('offers the solution only after a wrong try, when the homework allows it', async () => {
    moveAnswer = {
      data: { ketQua: 'sai', buoc: 0, soLanSai: 1, fen: MATE },
    };
    const user = userEvent.setup();
    await renderPublic();
    await screen.findByText('BTVN tuần Mẫu');
    await user.click(screen.getByRole('button', { name: 'a1: Xe trắng' }));
    await user.click(screen.getByRole('button', { name: 'a2' }));
    expect(
      await screen.findByText('Chưa đúng, thử lại nhé.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem lời giải' }));
    expect(await screen.findByText('Lời giải: Ra8#')).toBeInTheDocument();
    expect(publicCalls('btvnCongKhai/xemLoiGiai')[0]?.json).toEqual({
      token: TOKEN,
      bai: 0,
    });
  });
});

let permissions: AuthorizationSnapshot;
let homeworkOn = true;
const coachApi = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'chuongTrinh/cay')
    return { data: { capDo: [], chuDe: [], kyNang: [] } };
  if (path === 'baiTapCo/danhSach')
    return { data: { tong: 0, trang: 1, limit: 25, baiTap: [] } };
  if (path === 'boBaiTap/danhSach')
    return {
      data: {
        tong: 1,
        trang: 1,
        limit: 25,
        boBaiTap: [
          {
            id: 5,
            ten: 'Bộ chiếu hết',
            moTa: null,
            kyNangId: null,
            chiaSe: false,
            trangThai: 'hoat_dong',
            soBai: 1,
            cuaToi: true,
            coTheSua: true,
          },
        ],
      },
    };
  if (path.startsWith('btvn/') && !homeworkOn)
    return failure(404, 'ROUTE_NOT_FOUND');
  if (path === 'btvn/danhSach')
    return {
      data: {
        tong: 1,
        trang: 1,
        limit: 25,
        btvn: [
          {
            id: 3,
            ten: 'BTVN tuần Mẫu',
            lopId: 7,
            lopTen: 'Lớp Mẫu A1',
            boBaiTapId: 5,
            soBai: 1,
            choXemLoiGiai: false,
            hanNop: null,
            trangThai: 'mo',
            createdAt: null,
          },
        ],
      },
    };
  if (path === 'lop/findMany')
    return {
      data: [
        { id: 7, ten: 'Lớp Mẫu A1', trangThai: 'dang_mo' },
        { id: 8, ten: 'Lớp đã đóng', trangThai: 'da_dong' },
      ],
    };
  if (path === 'btvn/tao') return { data: { id: 3, soBai: 1 } };
  if (path === 'btvn/thuHoi') return { data: { soLink: 1 } };
  if (path === 'btvn/taoLink')
    return {
      data: { link: [{ hocVienId: 21, token: TOKEN, hetHan: '2026-12-24' }] },
    };
  if (path === 'btvn/chiTiet')
    return {
      data: {
        id: 3,
        ten: 'BTVN tuần Mẫu',
        lopId: 7,
        lopTen: 'Lớp Mẫu A1',
        soBai: 1,
        choXemLoiGiai: false,
        hanNop: null,
        trangThai: 'mo',
        createdAt: null,
        hocVien: [
          {
            hocVienId: 21,
            hoTen: 'Học viên Mẫu A',
            link: { trangThai: 'hoat_dong', hetHan: '2026-12-24' },
            soDung: 0,
            soXemLoiGiai: 0,
            soLanSai: 2,
            daLam: true,
          },
        ],
        roiLop: [{ hocVienId: 22, hetHan: '2026-12-24' }],
        baiTap: [],
      },
    };
  return new Response(null, { status: 404 });
});

async function renderLibrary(route: string) {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/bai-tap-co' element={<BaiTapCoPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(coachApi),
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

const grants = (...btvn: string[]): AuthorizationSnapshot => ({
  unrestricted: false,
  permissions: [
    {
      resource: { type: 'composite', id: 'edu.baiTapCo' },
      actions: ['view', 'manage'],
    },
    ...(btvn.length
      ? [
          {
            resource: { type: 'composite' as const, id: 'edu.btvn' },
            actions: btvn,
          },
        ]
      : []),
  ],
});
const coachCalls = (path: string) =>
  coachApi.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === path);

describe('homework by link in the library', () => {
  beforeEach(() => {
    coachApi.mockClear();
    homeworkOn = true;
    permissions = grants('view', 'manage');
  });

  it('gives a set to an open class and shows each link once, with the token after #', async () => {
    const user = userEvent.setup();
    await renderLibrary('/bai-tap-co?tab=bo');
    await user.click(
      await screen.findByRole('button', { name: 'Giao BTVN: Bộ chiếu hết' }),
    );
    const dialog = await screen.findByRole('dialog');
    const classField = within(dialog).getByLabelText('Lớp');
    await waitFor(() =>
      expect(within(classField).getAllByRole('option')).toHaveLength(2),
    );
    // A closed class is not offered.
    expect(within(classField).queryByText('Lớp đã đóng')).toBeNull();
    await user.selectOptions(classField, '7');
    await user.click(within(dialog).getByRole('button', { name: 'Giao BTVN' }));
    expect(
      await within(dialog).findByText(/link chỉ hiện một lần/u),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Học viên Mẫu A')).toBeInTheDocument();
    // One link at a time, with a warning against pasting them into a class chat; no "copy all".
    expect(within(dialog).getByText(/nhóm chat của lớp/u)).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: /tất cả/u }),
    ).toBeNull();
    expect(
      within(dialog).getByRole('button', {
        name: 'Sao chép link của Học viên Mẫu A',
      }),
    ).toBeInTheDocument();
    expect(coachCalls('btvn/tao')[0]?.json).toEqual({
      ten: 'Bộ chiếu hết',
      boBaiTapId: 5,
      lopId: 7,
      hanNop: null,
      choXemLoiGiai: false,
    });
    expect(coachCalls('btvn/taoLink')[0]?.json).toEqual({ id: 3, soNgay: 14 });
  });

  it('lists the homework given on its own tab', async () => {
    await renderLibrary('/bai-tap-co?tab=btvn');
    expect(await screen.findByText('BTVN tuần Mẫu')).toBeInTheDocument();
    expect(screen.getByText('Lớp Mẫu A1')).toBeInTheDocument();
  });

  it('resets a student’s work with a new link, and revokes the links of students who left', async () => {
    const user = userEvent.setup();
    await renderLibrary('/bai-tap-co?tab=btvn');
    await user.click(
      await screen.findByRole('button', { name: 'Xem BTVN tuần Mẫu' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Xoá bài đã làm và tạo link mới cho Học viên Mẫu A',
      }),
    );
    await waitFor(() =>
      expect(coachCalls('btvn/taoLink')[0]?.json).toEqual({
        id: 3,
        hocVienIds: [21],
        datLai: true,
      }),
    );
    expect(
      within(dialog).getByText(/1 học viên đã rời lớp/u),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: 'Thu hồi các link đó' }),
    );
    await waitFor(() =>
      expect(coachCalls('btvn/thuHoi')[0]?.json).toEqual({
        id: 3,
        hocVienId: 22,
      }),
    );
  });

  it('shows neither the tab nor the button while the server has the feature off', async () => {
    homeworkOn = false;
    await renderLibrary('/bai-tap-co?tab=bo');
    await screen.findByText('Bộ chiếu hết');
    await waitFor(() => expect(coachCalls('btvn/danhSach')).toHaveLength(1));
    expect(screen.queryByRole('tab', { name: 'BTVN qua link' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Giao BTVN/u })).toBeNull();
  });

  it('shows nothing of it to a person without the permission, and does not ask the server', async () => {
    permissions = grants();
    await renderLibrary('/bai-tap-co?tab=bo');
    await screen.findByText('Bộ chiếu hết');
    expect(screen.queryByRole('tab', { name: 'BTVN qua link' })).toBeNull();
    expect(coachCalls('btvn/danhSach')).toHaveLength(0);
  });
});
