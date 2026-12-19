import { apiClientToken } from '@nocobase/app-client';
import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  AuthorizationClient,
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

import { ContactTaskButton } from '../../client/pages/edu/viec-lien-he.js';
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
  lienHeId: null,
  tenLienHe: null,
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
let refuseCreate = false;
let mustPickBranch = false;
const STUDENTS = [
  { id: 5, ma: 'HV005', hoTen: 'Bé Ân Mẫu', coSoId: 3 },
  { id: 6, ma: 'HV006', hoTen: 'Bé Bình Mẫu', coSoId: null },
];
let students: readonly object[] = STUDENTS;
/** How the next reads of the students go: answered, refused, or never answered. */
let studentRead: 'ok' | 'fail' | 'wait' = 'ok';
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
        phaiChonCoSo: mustPickBranch,
        nguoi: [
          { id: 'u-me', ten: 'HLV Mẫu', laToi: true },
          ...(canAssign
            ? [
                { id: 'u-2', ten: 'Kế toán Mẫu', laToi: false },
                { id: 'u-bot', ten: 'Trợ lý', laToi: false, laTroLy: true },
              ]
            : []),
        ],
      },
    };
  if (path === 'coSo/findMany') return { data: [{ id: 3, ten: 'Cơ sở Mẫu' }] };
  if (path === 'hocVien/findMany') {
    if (studentRead === 'fail') return new Response(null, { status: 500 });
    if (studentRead === 'wait') return new Promise<never>(() => {});
    return { data: students };
  }
  if (path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'viec/tao')
    return refuseCreate
      ? Response.json(
          {
            error: {
              code: 403,
              status: 'PERMISSION_DENIED',
              reason: 'EDU_OUT_OF_SCOPE',
              domain: 'edu',
              message: 'no',
            },
          },
          { status: 403 },
        )
      : { data: { id: 9 } };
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

const reset = (): void => {
  api.mockClear();
  rows = [];
  canAssign = false;
  refuseCreate = false;
  mustPickBranch = false;
  students = STUDENTS;
  studentRead = 'ok';
};

/** Opens "Thêm việc" and hands back the dialog. */
async function openForm(): Promise<HTMLElement> {
  await render();
  await userEvent.click(
    await screen.findByRole('button', { name: 'Thêm việc' }),
  );
  return screen.findByRole('dialog');
}

const SEARCH = 'Học viên liên quan (gõ tên hoặc mã)';
const BOT_HINT =
  'Trợ lý AI sẽ đọc nội dung này. Gắn học viên ở ô "Học viên liên quan" thay vì ghi tên. Hạn chế ghi số điện thoại, địa chỉ, chuyện sức khỏe, gia đình.';
const LINKED_HINT =
  'Trợ lý AI sẽ đọc nội dung này. Học viên đã được gắn, không cần ghi tên. Hạn chế ghi số điện thoại, địa chỉ, chuyện sức khỏe, gia đình.';

describe('the to-do list page', () => {
  beforeEach(reset);

  const branchField = (dialog: HTMLElement) =>
    within(dialog).getByLabelText<HTMLSelectElement>('Cơ sở');
  const shownBranch = (dialog: HTMLElement) =>
    branchField(dialog).selectedOptions[0]?.textContent;
  const branchNames = (dialog: HTMLElement) =>
    [...branchField(dialog).options].map((option) => option.textContent);

  it('says "Chung CLB" while no branch is chosen', async () => {
    canAssign = true;
    const dialog = await openForm();
    await waitFor(() =>
      expect(branchNames(dialog)).toEqual(['Chung CLB', 'Cơ sở Mẫu']),
    );
    expect(shownBranch(dialog)).toBe('Chung CLB');
  });

  it('asks who assigns within their branches to choose, but only for somebody else', async () => {
    canAssign = true;
    mustPickBranch = true;
    const dialog = await openForm();
    await waitFor(() => expect(shownBranch(dialog)).toBe('Chung CLB'));
    await userEvent.selectOptions(
      await within(dialog).findByLabelText('Giao cho'),
      'u-2',
    );
    expect(shownBranch(dialog)).toBe('Chọn…');
    expect(branchNames(dialog)).toEqual(['Chọn…', 'Cơ sở Mẫu']);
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
      within(dialog).getByLabelText('Lý do hoặc kết quả (không bắt buộc)'),
      'ghi nhầm',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Đánh dấu xong' }),
    );
    await waitFor(() =>
      expect(calls('viec/xong')[0]?.json).toEqual({ id: 1, lyDo: 'ghi nhầm' }),
    );

    expect(screen.getByText(/Lý do\/kết quả: ghi nhầm/)).toBeInTheDocument();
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

  it('lists the tasks of one contact, shows the contact on a task and opens the board on it', async () => {
    rows = [task({ id: 4, lienHeId: 7, tenLienHe: 'Phụ huynh Mẫu' })];
    await render('/viec?lienHeId=7&loc=tat_ca');
    const link = await screen.findByRole('link', {
      name: 'Liên hệ: Phụ huynh Mẫu',
    });
    expect(link).toHaveAttribute(
      'href',
      `/tuyen-sinh?tim=${encodeURIComponent('Phụ huynh Mẫu')}`,
    );
    expect(calls('viec/danhSach')[0]?.json).toMatchObject({
      loc: 'tat_ca',
      lienHeId: 7,
    });
    expect(screen.getByRole('link', { name: 'Bỏ lọc' })).toHaveAttribute(
      'href',
      '/viec',
    );
  });

  it('shows one hint under the text, the notice for the AI assistant when it is chosen', async () => {
    canAssign = true;
    const dialog = await openForm();
    const person = await within(dialog).findByLabelText('Giao cho');
    const content = within(dialog).getByLabelText('Nội dung');
    // "Giao cho" comes first, so the notice is known before anything is typed.
    expect(person.compareDocumentPosition(content)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(content).toHaveAccessibleDescription(/Tối đa 500 ký tự/);
    await userEvent.selectOptions(person, 'u-bot');
    expect(content).toHaveAccessibleDescription(BOT_HINT);
    expect(within(dialog).queryByText(/Tối đa 500 ký tự/)).toBeNull();

    await userEvent.type(within(dialog).getByLabelText(SEARCH), 'hv005');
    await userEvent.click(
      await within(dialog).findByRole('button', { name: /HV005/ }),
    );
    expect(content).toHaveAccessibleDescription(LINKED_HINT);
  });

  it('keeps the form open on Enter in the student box, and takes the only match', async () => {
    const dialog = await openForm();
    await userEvent.type(within(dialog).getByLabelText('Nội dung'), 'Nhắc');
    const search = within(dialog).getByLabelText(SEARCH);
    // Two matches: Enter does nothing.
    await userEvent.type(search, 'be{Enter}');
    expect(within(dialog).queryByText(/Đã gắn/)).toBeNull();
    await userEvent.clear(search);
    await userEvent.type(search, 'be an{Enter}');
    expect(
      within(dialog).getByText('Đã gắn: HV005 — Bé Ân Mẫu'),
    ).toBeInTheDocument();
    expect(calls('viec/tao')).toHaveLength(0);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('picks a student with a click, keeps the choice while typing, and drops it on request', async () => {
    const dialog = await openForm();
    await userEvent.type(within(dialog).getByLabelText('Nội dung'), 'Nhắc');
    const search = within(dialog).getByLabelText(SEARCH);
    await userEvent.type(search, 'be an');
    const found = await within(dialog).findByRole('button', {
      name: 'HV005 — Bé Ân Mẫu · Cơ sở Mẫu',
    });
    expect(within(dialog).queryByRole('button', { name: /Bình/ })).toBeNull();
    await userEvent.click(found);
    await userEvent.type(search, ' ');
    expect(
      within(dialog).getByText('Đã gắn: HV005 — Bé Ân Mẫu'),
    ).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Bỏ chọn' }),
    );
    expect(within(dialog).queryByText(/Đã gắn/)).toBeNull();
    await userEvent.clear(search);
    await userEvent.type(search, 'hv006');
    await userEvent.click(
      // No branch on the row: no branch name beside it.
      within(dialog).getByRole('button', { name: 'HV006 — Bé Bình Mẫu' }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(calls('viec/tao')[0]?.json).toMatchObject({ hocVienId: 6 }),
    );
  });

  it('says the students are loading', async () => {
    studentRead = 'wait';
    const dialog = await openForm();
    expect(
      within(dialog).getByText('Đang tải danh sách học viên…'),
    ).toBeInTheDocument();
  });

  it('says the students did not load, lets the task be saved and reads them again', async () => {
    studentRead = 'fail';
    const dialog = await openForm();
    expect(
      await within(dialog).findByText(
        'Không tải được danh sách học viên. Bạn vẫn lưu việc được.',
      ),
    ).toBeInTheDocument();
    studentRead = 'ok';
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Thử lại' }),
    );
    await userEvent.type(within(dialog).getByLabelText(SEARCH), 'zzz');
    expect(
      await within(dialog).findByText(
        'Không tìm thấy học viên. Thử gõ mã hoặc một phần tên.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole('button', { name: 'Thử lại' }),
    ).toBeNull();
    await userEvent.type(within(dialog).getByLabelText('Nội dung'), 'Gọi');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(calls('viec/tao')).toHaveLength(1));
  });

  it('says when only the first 20 matches are shown', async () => {
    students = Array.from({ length: 21 }, (_, index) => ({
      id: index + 1,
      ma: `HV${100 + index}`,
      hoTen: 'Bé Mẫu',
    }));
    const dialog = await openForm();
    await userEvent.type(within(dialog).getByLabelText(SEARCH), 'mau');
    expect(
      await within(dialog).findByText(
        'Đang hiện 20 kết quả đầu. Gõ thêm tên hoặc mã.',
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getAllByRole('button', { name: /Bé Mẫu/ }),
    ).toHaveLength(20);
  });

  it('asks for a branch once and moves to the branch box when a task without one is refused', async () => {
    canAssign = true;
    refuseCreate = true;
    const dialog = await openForm();
    await userEvent.selectOptions(
      await within(dialog).findByLabelText('Giao cho'),
      'u-2',
    );
    await userEvent.type(within(dialog).getByLabelText('Nội dung'), 'Gọi');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Hãy chọn cơ sở bạn quản lý, rồi bấm Lưu.',
    );
    expect(within(dialog).getAllByRole('alert')).toHaveLength(1);
    const branches = within(dialog).getByLabelText<HTMLSelectElement>('Cơ sở');
    await waitFor(() => expect(branches).toHaveFocus());
    await userEvent.selectOptions(branches, branches.options[1]!);
    expect(within(dialog).queryAllByRole('alert')).toHaveLength(0);
  });
});

describe('a task from an admissions contact', () => {
  beforeEach(reset);

  it('puts "Giao cho" first and warns when the AI assistant will read the text', async () => {
    canAssign = true;
    await renderWithApp(
      <AuthenticationProvider>
        <ContactTaskButton lienHeId={7} />
      </AuthenticationProvider>,
      {
        namespace: packageMetadata.name,
        namespaces: { [packageMetadata.name]: viVN },
        fetch: answerApi(api),
        services: (app) => {
          app.container.instance(authenticationClientToken, {
            getSession: async () => ({ data: null }),
          });
          app.container.singleton(
            authorizationClientToken,
            (resolver) =>
              new AuthorizationClient(resolver.resolve(apiClientToken)),
          );
        },
      },
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Tạo việc' }),
    );
    const dialog = await screen.findByRole('dialog');
    const person = await within(dialog).findByLabelText('Giao cho');
    const content = within(dialog).getByLabelText('Nội dung');
    expect(person.compareDocumentPosition(content)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(content).toHaveAccessibleDescription(/Tối đa 500 ký tự/);
    await userEvent.selectOptions(person, 'u-bot');
    expect(content).toHaveAccessibleDescription(
      'Trợ lý AI sẽ đọc nội dung này. Đừng ghi tên, số điện thoại, địa chỉ hay chuyện sức khỏe, gia đình nếu không thật cần.',
    );
  });
});
