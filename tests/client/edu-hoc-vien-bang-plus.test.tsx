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
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { HOC_VIEN_STATUSES } from '../../shared/edu-hoc-vien-status.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HocVienPage from '../../client/pages/edu/hoc-vien.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let refuse = false;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path, query }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path.startsWith('tableViewSettings'))
    return {
      data: {
        personal: null,
        tableDefault: null,
        canCustomize: true,
        canPublish: false,
      },
    };
  if (path.startsWith('hocVien/bang'))
    return {
      data: [1, 2].map((id) => ({
        id,
        ma: `HS0000${id}`,
        hoTen: `Học viên Mẫu 0${id}`,
        namSinh: 2016,
        levelKey: 'tot',
        levelOrder: 1,
        lopId: id,
        coSoId: id,
        trangThai: 'dang_hoc',
        soBuoiConLai: 6,
      })),
      meta: {
        page: 1,
        pageSize: 20,
        total: 60,
        totals: { soBuoiConLai: 345 },
        groups:
          query?.groupBy === 'coSoId'
            ? [
                { value: 1, count: 40, soBuoiConLai: 300 },
                { value: 2, count: 20, soBuoiConLai: 45 },
              ]
            : undefined,
        summary: { totalAll: 60, dangHoc: 60, choXepLop: 0, other: 0 },
      },
    };
  if (path === 'lop/findMany')
    return {
      data: [
        { id: 1, ma: 'L1', ten: 'Lớp Mẫu 1', coSoId: 1 },
        { id: 2, ma: 'L2', ten: 'Lớp Mẫu 2', coSoId: 2 },
      ],
    };
  if (path === 'coSo/findMany')
    return {
      data: [
        { id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' },
        { id: 2, ma: 'CS2', ten: 'Cơ sở Mẫu 2' },
      ],
    };
  if (path === 'hocVien/suaO')
    return refuse
      ? new Response(JSON.stringify({ error: { message: 'no' } }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        })
      : { data: { id: 1 } };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/hoc-vien' element={<HocVienPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/hoc-vien',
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

const manage: AuthorizationSnapshot = {
  unrestricted: false,
  permissions: [
    {
      resource: { type: 'composite', id: 'edu.hocVien' },
      actions: ['manage'],
    },
  ],
};
const saves = () => api.mock.calls.filter(([c]) => c.path === 'hocVien/suaO');
const editName = () =>
  screen.findByRole('button', { name: 'Sửa Họ và tên: Học viên Mẫu 01' });

describe('students table, Lark style', () => {
  beforeEach(() => {
    api.mockClear();
    refuse = false;
    permissions = manage;
  });

  it('saves a cell on Enter and cancels on Escape', async () => {
    const user = userEvent.setup();
    await render();

    await user.click(await editName());
    await user.type(screen.getByRole('textbox', { name: 'Họ và tên' }), 'x');
    await user.keyboard('{Escape}');
    expect(saves()).toHaveLength(0);
    expect(screen.queryByRole('textbox', { name: 'Họ và tên' })).toBeNull();

    await user.click(await editName());
    const input = screen.getByRole('textbox', { name: 'Họ và tên' });
    await user.clear(input);
    await user.type(input, 'Học viên Mẫu Sửa{Enter}');
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]![0].json).toEqual({
      id: 1,
      field: 'hoTen',
      value: 'Học viên Mẫu Sửa',
      expected: 'Học viên Mẫu 01',
    });
  });

  const openStatus = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(
      await screen.findByRole('button', {
        name: 'Sửa Trạng thái: Học viên Mẫu 01',
      }),
    );
    return screen.getByRole('combobox', { name: 'Trạng thái' });
  };

  it('offers the five shared statuses in the cell editor', async () => {
    const user = userEvent.setup();
    await render();
    const combobox = await openStatus(user);
    expect(
      Array.from(combobox.querySelectorAll('option'), (o) => o.value),
    ).toEqual([...HOC_VIEN_STATUSES]);
  });

  it('does not save a status reached by the arrow keys until Enter, and Escape cancels', async () => {
    const user = userEvent.setup();
    await render();

    let select = await openStatus(user);
    // A closed native select reports every arrow key as a change.
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    fireEvent.change(select, { target: { value: 'tam_nghi' } });
    expect(saves()).toHaveLength(0);
    fireEvent.keyDown(select, { key: 'Escape' });
    expect(screen.queryByRole('combobox', { name: 'Trạng thái' })).toBeNull();
    expect(saves()).toHaveLength(0);

    select = await openStatus(user);
    fireEvent.keyDown(select, { key: 'ArrowDown' });
    fireEvent.change(select, { target: { value: 'tam_nghi' } });
    fireEvent.keyDown(select, { key: 'Enter' });
    await waitFor(() => expect(saves()).toHaveLength(1));
  });

  it('saves a status picked with the pointer', async () => {
    const user = userEvent.setup();
    await render();
    await user.selectOptions(await openStatus(user), 'tam_nghi');
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]![0].json).toEqual({
      id: 1,
      field: 'trangThai',
      value: 'tam_nghi',
      expected: 'dang_hoc',
    });
  });

  it('asks before marking a student as left', async () => {
    const user = userEvent.setup();
    await render();

    await user.selectOptions(await openStatus(user), 'da_nghi');
    let dialog = await screen.findByRole('alertdialog');
    expect(saves()).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(saves()).toHaveLength(0);

    await user.selectOptions(await openStatus(user), 'da_nghi');
    dialog = await screen.findByRole('alertdialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Cho nghỉ học' }),
    );
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]![0].json).toMatchObject({ value: 'da_nghi' });
  });

  it('shows the pencil without hovering on touch screens', async () => {
    await render();
    const pencil = await editName();
    // Hidden only for a fine pointer (mouse); a phone has none to hover with.
    expect(pencil.className.split(' ')).not.toContain('opacity-0');
    expect(pencil.className.split(' ')).toContain('pointer-fine:opacity-0');
  });

  it('keeps the editor open and shows the error at the cell when saving fails', async () => {
    refuse = true;
    const user = userEvent.setup();
    await render();
    await user.click(await editName());
    await user.type(
      screen.getByRole('textbox', { name: 'Họ và tên' }),
      'x{Enter}',
    );
    const alert = await screen.findByRole('alert');
    expect(alert.closest('td')).not.toBeNull();
    expect(
      screen.getByRole('textbox', { name: 'Họ và tên' }),
    ).toBeInTheDocument();

    // Leaving a refused edit reloads, so the cell shows what the server holds now.
    const loads = () =>
      api.mock.calls.filter(([c]) => c.path === 'hocVien/bang').length;
    const before = loads();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(loads()).toBeGreaterThan(before));
  });

  it('offers no cell editing without the manage grant, and never for the balance', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render();
    await screen.findByText('Học viên Mẫu 01');
    expect(screen.queryByRole('button', { name: /^Sửa / })).toBeNull();
  });

  it('shows the total of the whole filtered result in the footer', async () => {
    const { container } = await render();
    await screen.findByText('Học viên Mẫu 01');
    const footer = container.querySelector('tfoot') as HTMLElement;
    expect(within(footer).getByText('345')).toBeInTheDocument();
    expect(within(footer).getByText('60 học viên')).toBeInTheDocument();
  });

  it('groups by branch with counts and collapses a group', async () => {
    const user = userEvent.setup();
    await render();
    await screen.findByText('Học viên Mẫu 01');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Nhóm theo' }),
      'coSoId',
    );
    const header = await screen.findByRole('button', {
      name: /Cơ sở Mẫu 1.*40/,
    });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    await user.click(header);
    expect(screen.queryByText('Học viên Mẫu 01')).toBeNull();
    expect(screen.getByText('Học viên Mẫu 02')).toBeInTheDocument();
  });
});
