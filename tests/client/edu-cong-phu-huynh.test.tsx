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

import PhuHuynhPage from '../../client/pages/edu/phu-huynh.js';
import ParentChildPortalPage from '../../client/pages/ph-hoc-vien.js';
import ParentPortalPage from '../../client/pages/ph.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

/**
 * The parent portal on the client (D4-01b, D4-03b): the parent's public pages `/ph#<token>` and `/ph/hoc-vien/:id`, and
 * the staff's link button. Every name and number is made up.
 */
const TOKEN = 'A'.repeat(43);

const failure = (status: number, reason: string) =>
  Response.json({ error: { status: 'X', reason, message: 'no' } }, { status });

let openAnswer: Response | object;
let childAnswer: () => Response | object;
let overviewAnswer: () => Response | object;
const publicApi = vi.fn(({ path }: ApiCall) => {
  if (path === 'congPhuHuynh/moLink') return openAnswer;
  if (path === 'congPhuHuynh/tongQuan') return overviewAnswer();
  if (path === 'congPhuHuynh/hocVien') return childAnswer();
  if (path === 'congPhuHuynh/baoNghi') return { data: {} };
  if (path === 'congPhuHuynh/dangXuat') return { data: { ok: true } };
  return new Response(null, { status: 404 });
});
const getSession = vi.fn(async () => ({ data: null }));

async function renderPortal(route = `/ph#${TOKEN}`) {
  // The page cleans the real address bar, so the test gives it one that carries the token.
  window.history.replaceState(null, '', route);
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/' element={<p>Trang gốc</p>} />
        <Route path='/ph' element={<ParentPortalPage />} />
        <Route path='/ph/hoc-vien/:id' element={<ParentChildPortalPage />} />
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

describe('the parent portal page', () => {
  beforeEach(() => {
    publicApi.mockClear();
    window.localStorage.clear();
    window.sessionStorage.clear();
    openAnswer = { data: { hetHan: '2027-01-10T00:00:00.000Z' } };
    overviewAnswer = () => ({
      data: {
        con: [
          { id: 1, ten: 'Nguyễn M. An', lop: 'Lớp Mẫu A1' },
          { id: 2, ten: 'Nguyễn M. Bình', lop: null },
        ],
        hetHan: '2027-01-10T00:00:00.000Z',
      },
    });
  });

  it('sends the token in the body only, takes it out of the address and keeps it nowhere', async () => {
    await renderPortal();
    expect(await screen.findByText('Nguyễn M. An')).toBeInTheDocument();
    expect(screen.getByText('Lớp: Lớp Mẫu A1')).toBeInTheDocument();
    expect(screen.getByText('Chưa xếp lớp')).toBeInTheDocument();
    expect(screen.getByText(/đến ngày 10\/01\/2027/u)).toBeInTheDocument();
    const [call] = publicCalls('congPhuHuynh/moLink');
    expect(call?.method).toBe('POST');
    expect(call?.json).toEqual({ token: TOKEN });
    expect(publicApi.mock.calls.map(([c]) => c.path).join()).not.toContain(
      TOKEN,
    );
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/ph');
    expect(
      JSON.stringify([window.localStorage, window.sessionStorage]),
    ).not.toContain(TOKEN);
  });

  it('asks for the last four digits, says when they are wrong, and sends them in the body', async () => {
    openAnswer = failure(400, 'EDU_PORTAL_DIGITS_REQUIRED');
    const user = userEvent.setup();
    await renderPortal();
    const field = await screen.findByLabelText(
      '4 số cuối số điện thoại của phụ huynh',
    );
    expect(screen.queryByText('Nguyễn M. An')).toBeNull();
    expect(publicCalls('congPhuHuynh/tongQuan')).toHaveLength(0);

    openAnswer = failure(400, 'EDU_PORTAL_DIGITS_WRONG');
    await user.type(field, '99a99');
    await user.click(
      screen.getByRole('button', { name: 'Xem thông tin của con' }),
    );
    expect(await screen.findByText(/4 số này không khớp/u)).toBeInTheDocument();

    openAnswer = { data: { hetHan: '2027-01-10T00:00:00.000Z' } };
    const again = screen.getByLabelText(
      '4 số cuối số điện thoại của phụ huynh',
    );
    await user.clear(again);
    await user.type(again, '0001');
    await user.click(
      screen.getByRole('button', { name: 'Xem thông tin của con' }),
    );
    expect(await screen.findByText('Nguyễn M. An')).toBeInTheDocument();
    expect(publicCalls('congPhuHuynh/moLink').at(-1)?.json).toEqual({
      token: TOKEN,
      bonSo: '0001',
    });
  });

  it('uses the session cookie when opened again without a token, and signs out', async () => {
    const user = userEvent.setup();
    await renderPortal('/ph');
    expect(await screen.findByText('Nguyễn M. An')).toBeInTheDocument();
    expect(publicCalls('congPhuHuynh/moLink')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Thoát' }));
    expect(await screen.findByText(/phiên đã kết thúc/u)).toBeInTheDocument();
    expect(publicCalls('congPhuHuynh/dangXuat')[0]?.json).toEqual({});
    expect(screen.queryByText('Nguyễn M. An')).toBeNull();
  });

  it('asks for the private link again when there is no session', async () => {
    overviewAnswer = () => failure(401, 'EDU_PORTAL_SESSION_REQUIRED');
    await renderPortal('/ph');
    expect(
      await screen.findByText(/Hãy mở lại link riêng/u),
    ).toBeInTheDocument();
  });

  it('says a wrong, expired or revoked link is no longer usable, without asking for anything else', async () => {
    openAnswer = failure(404, 'EDU_PORTAL_LINK_UNAVAILABLE');
    await renderPortal();
    expect(
      await screen.findByText(/Link này không tồn tại/u),
    ).toBeInTheDocument();
    expect(publicCalls('congPhuHuynh/tongQuan')).toHaveLength(0);
  });

  it('goes where an unknown address goes while the portal is off', async () => {
    openAnswer = failure(404, 'ROUTE_NOT_FOUND');
    await renderPortal();
    expect(await screen.findByText('Trang gốc')).toBeInTheDocument();
  });

  it('asks for patience when there were too many tries, and lets the parent try again', async () => {
    openAnswer = failure(429, 'EDU_PORTAL_RATE_LIMITED');
    const user = userEvent.setup();
    await renderPortal();
    expect(
      await screen.findByText(/Có quá nhiều lượt truy cập/u),
    ).toBeInTheDocument();
    openAnswer = { data: { hetHan: '2027-01-10T00:00:00.000Z' } };
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Nguyễn M. An')).toBeInTheDocument();
  });
});

const CHILD = {
  con: {
    id: 1,
    ten: 'Nguyễn M. An',
    lop: 'Lớp Mẫu A1',
    lichTuan: [{ thu: 3, gioBatDau: '18:00', gioKetThuc: '19:30' }],
  },
  soBuoi: {
    dangHoc: 7,
    choCong: 20,
    ky: { kySo: 2, soBuoi: 10, daHoc: 3, conLai: 7 },
  },
  buoiGanDay: [
    {
      ngay: '2027-01-05',
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      lop: 'Lớp Mẫu A1',
      trangThai: 'vang_co_phep',
    },
  ],
  nhanXetThang: [
    { ky: '2026-12', noiDung: 'Con tiến bộ ở tàn cuộc.' },
    { ky: '2026-K3', noiDung: 'Con tập trung hơn.' },
  ],
  lichSapToi: [
    {
      ngay: '2027-01-12',
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      trangThai: 'huy',
      hocBu: false,
      baoNghi: null,
    },
    {
      ngay: '2027-01-19',
      gioBatDau: '18:00',
      gioKetThuc: '19:30',
      trangThai: 'du_kien',
      hocBu: false,
      baoNghi: 'co_the',
    },
  ],
};

describe('the page of one child in the parent portal', () => {
  beforeEach(() => {
    publicApi.mockClear();
    childAnswer = () => ({ data: CHILD });
    overviewAnswer = () => ({
      data: {
        con: [{ id: 1, ten: 'Nguyễn M. An', lop: 'Lớp Mẫu A1' }],
        hetHan: '2027-01-10T00:00:00.000Z',
      },
    });
  });

  it('reports an absence only after the parent confirms it', async () => {
    const user = userEvent.setup();
    await renderPortal('/ph/hoc-vien/1');
    await user.click(await screen.findByRole('button', { name: 'Báo nghỉ' }));
    expect(publicCalls('congPhuHuynh/baoNghi')).toHaveLength(0);
    childAnswer = () => ({
      data: {
        ...CHILD,
        lichSapToi: [{ ...CHILD.lichSapToi[1]!, baoNghi: 'da_bao' }],
      },
    });
    await user.click(screen.getByRole('button', { name: 'Gửi báo nghỉ' }));
    expect(await screen.findByText('Đã báo nghỉ')).toBeInTheDocument();
    expect(publicCalls('congPhuHuynh/baoNghi')[0]?.json).toEqual({
      hocVienId: 1,
      ngay: '2027-01-19',
      gioBatDau: '18:00',
    });
  });

  it('is one tap from the link and shows the sessions, lessons, attendance and comments', async () => {
    const user = userEvent.setup();
    await renderPortal('/ph');
    await user.click(
      await screen.findByRole('link', { name: /Nguyễn M\. An/u }),
    );
    const sessions = await screen.findByRole('region', { name: 'Số buổi' });
    expect(sessions).toHaveTextContent('Đang học7');
    expect(sessions).toHaveTextContent('Chờ cộng20');
    expect(sessions).toHaveTextContent('Kỳ 2: đã học 3/10 buổi, còn 7 buổi.');
    expect(publicCalls('congPhuHuynh/hocVien')[0]?.json).toEqual({
      hocVienId: 1,
    });

    const lessons = screen.getByRole('region', { name: 'Lịch sắp tới' });
    expect(lessons).toHaveTextContent('Thứ Ba 18:00–19:30');
    expect(lessons).toHaveTextContent('Thứ Ba 12/01/2027');
    expect(within(lessons).getByText('Đã hủy')).toBeInTheDocument();
    const recent = screen.getByRole('region', { name: 'Điểm danh gần đây' });
    expect(recent).toHaveTextContent('05/01/2027');
    expect(recent).toHaveTextContent('Vắng có phép');
    const comments = screen.getByRole('region', { name: 'Nhận xét' });
    expect(comments).toHaveTextContent('Tháng 12/2026');
    expect(comments).toHaveTextContent('Con tiến bộ ở tàn cuộc.');
    expect(comments).toHaveTextContent('Nhận xét định kỳ lần 3 năm 2026');
  });

  it('says how many sessions were attended beyond the ones registered', async () => {
    childAnswer = () => ({
      data: { ...CHILD, soBuoi: { dangHoc: -2, choCong: 0, ky: null } },
    });
    await renderPortal('/ph/hoc-vien/1');
    const sessions = await screen.findByRole('region', { name: 'Số buổi' });
    expect(sessions).toHaveTextContent('Đang học0');
    expect(sessions).toHaveTextContent('vượt số buổi đã đăng ký: 2 buổi');
  });

  it('says a child that is not of this family was not found', async () => {
    childAnswer = () => failure(404, 'EDU_PORTAL_CHILD_NOT_FOUND');
    await renderPortal('/ph/hoc-vien/99');
    expect(
      await screen.findByText('Không tìm thấy học viên này.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('asks nothing for an address that is not a number', async () => {
    await renderPortal('/ph/hoc-vien/abc');
    expect(
      await screen.findByText('Không tìm thấy học viên này.'),
    ).toBeInTheDocument();
    expect(publicCalls('congPhuHuynh/hocVien')).toHaveLength(0);
  });

  it('asks for the private link again without a session, and leaves when the portal is off', async () => {
    childAnswer = () => failure(401, 'EDU_PORTAL_SESSION_REQUIRED');
    const first = await renderPortal('/ph/hoc-vien/1');
    expect(
      await screen.findByText(/Hãy mở lại link riêng/u),
    ).toBeInTheDocument();
    first.unmount();
    childAnswer = () => failure(404, 'ROUTE_NOT_FOUND');
    await renderPortal('/ph/hoc-vien/1');
    expect(await screen.findByText('Trang gốc')).toBeInTheDocument();
  });
});

let permissions: AuthorizationSnapshot;
let portalOn = true;
let links: object[] = [];
const staffApi = vi.fn(({ method, path }: ApiCall) => {
  if (path.startsWith('tableViewSettings'))
    return {
      data: {
        personal: null,
        tableDefault: null,
        canCustomize: true,
        canPublish: false,
      },
    };
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'phuHuynh/count') return { data: 1 };
  if (path === 'phuHuynh/findMany')
    return {
      data: [
        {
          id: 7,
          ma: 'PH00007',
          hoTen: 'Phụ huynh Mẫu 07',
          soDienThoai: '0900000007',
          zalo: null,
        },
      ],
    };
  if (path.startsWith('congPhuHuynh/') && !portalOn)
    return failure(404, 'ROUTE_NOT_FOUND');
  if (path === 'congPhuHuynh/danhSach') return { data: { link: links } };
  if (path === 'congPhuHuynh/taoLink')
    return {
      data: {
        phuHuynhId: 7,
        token: TOKEN,
        hetHan: '2027-03-10T00:00:00.000Z',
      },
    };
  if (path === 'congPhuHuynh/thuHoi')
    return { data: { soLink: 1, soPhien: 0 } };
  return new Response(null, { status: 404 });
});

async function renderParents() {
  window.history.replaceState(null, '', '/phu-huynh');
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/phu-huynh' element={<PhuHuynhPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/phu-huynh',
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(staffApi),
      plugins: [tableViews()],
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

const grants = (...actions: string[]): AuthorizationSnapshot => ({
  unrestricted: false,
  permissions: actions.length
    ? [{ resource: { type: 'composite', id: 'edu.congPhuHuynh' }, actions }]
    : [],
});

const staffCalls = (path: string) =>
  staffApi.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === path);

const BUTTON = 'Link cổng phụ huynh của Phụ huynh Mẫu 07';

describe('the portal link of a parent, for the staff', () => {
  beforeEach(() => {
    staffApi.mockClear();
    portalOn = true;
    links = [];
    permissions = grants('view', 'manage');
  });

  it('makes a link and copies the Zalo message in three taps', async () => {
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined);
    await renderParents();
    await user.click(await screen.findByRole('button', { name: BUTTON }));
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText('Chưa có link nào.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Tạo link' }));
    const message = await within(dialog).findByLabelText(
      'Lời nhắn gửi phụ huynh',
    );
    expect(message).toHaveValue(
      `Chào phụ huynh Phụ huynh Mẫu 07, Cờ vua Dương Sinh gửi link riêng để phụ huynh xem thông tin của con: ${window.location.origin}/ph#${TOKEN}\nLink dùng đến ngày 10/03/2027. Lần đầu mở, phụ huynh nhập 4 số cuối số điện thoại đã đăng ký. Phụ huynh vui lòng không chuyển link cho người khác.`,
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Sao chép lời nhắn Zalo' }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining(`/ph#${TOKEN}`),
      ),
    );
    expect(staffCalls('congPhuHuynh/taoLink')[0]?.json).toEqual({
      phuHuynhId: 7,
    });
    // Closing forgets the token.
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await user.click(screen.getByRole('button', { name: BUTTON }));
    expect(
      within(await screen.findByRole('dialog')).queryByLabelText(
        'Lời nhắn gửi phụ huynh',
      ),
    ).toBeNull();
  });

  it('shows the state of a live link and revokes it', async () => {
    links = [
      {
        phuHuynhId: 7,
        trangThai: 'hoat_dong',
        hetHan: '2027-03-10T00:00:00.000Z',
        soLanMo: 2,
      },
    ];
    const user = userEvent.setup();
    await renderParents();
    await user.click(await screen.findByRole('button', { name: BUTTON }));
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(
        'Link đang dùng được đến 10/03/2027. Số lần đã mở: 2.',
      ),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: 'Thu hồi link' }),
    );
    await waitFor(() =>
      expect(staffCalls('congPhuHuynh/thuHoi')[0]?.json).toEqual({
        phuHuynhId: 7,
      }),
    );
  });

  it('only shows the state to somebody who may not make links', async () => {
    permissions = grants('view');
    const user = userEvent.setup();
    await renderParents();
    await user.click(await screen.findByRole('button', { name: BUTTON }));
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText('Chưa có link nào.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Tạo link' }),
    ).toBeNull();
  });

  it('shows no button while the server has the portal off', async () => {
    portalOn = false;
    await renderParents();
    expect(await screen.findByText('Phụ huynh Mẫu 07')).toBeInTheDocument();
    await waitFor(() =>
      expect(staffCalls('congPhuHuynh/danhSach')).toHaveLength(1),
    );
    expect(screen.queryByRole('button', { name: BUTTON })).toBeNull();
  });

  it('shows no button, and asks nothing, without the grant', async () => {
    permissions = grants();
    await renderParents();
    expect(await screen.findByText('Phụ huynh Mẫu 07')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: BUTTON })).toBeNull();
    expect(staffCalls('congPhuHuynh/danhSach')).toHaveLength(0);
  });
});
