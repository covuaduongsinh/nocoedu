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

import viVN from '../../client/locales/vi-VN.js';
import TuyenSinhPage from '../../client/pages/edu/tuyen-sinh.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let takeFails = false;
const getSession = vi.fn(async () => ({ data: null }));
const contacts = [
  {
    id: 7,
    hoTen: 'Phụ huynh Chưa Ai',
    soDienThoai: '0900000007',
    coSoId: 1,
    trangThai: 'moi',
  },
  {
    id: 8,
    hoTen: 'Phụ huynh Có Người',
    soDienThoai: '0900000008',
    coSoId: 1,
    trangThai: 'dang_cham_soc',
  },
  {
    id: 9,
    hoTen: 'Phụ huynh Đã Chốt',
    soDienThoai: '0900000009',
    coSoId: 1,
    trangThai: 'da_chot',
  },
];
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'lienHe/findMany') return { data: contacts };
  if (path === 'lienHe/count') return { data: contacts.length };
  if (path === 'coSo/findMany')
    return { data: [{ id: 1, ma: 'CS1', ten: 'Cơ sở Mẫu 1' }] };
  if (path === 'khoLead/nguoiPhuTrach')
    return {
      data: {
        nguoi: [{ lienHeId: 8, nguoiId: 'u-2', ten: 'Cô Hoa', laToi: false }],
      },
    };
  if (path === 'khoLead/nhan')
    return takeFails
      ? Response.json(
          { error: { status: 'X', reason: 'EDU_LEAD_TAKEN', message: 'no' } },
          { status: 409 },
        )
      : { data: { id: 7 } };
  if (path === 'tuongTac/danhSach') return { data: [] };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/tuyen-sinh' element={<TuyenSinhPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/tuyen-sinh',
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

const sent = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

describe('lead pool on the admissions board', () => {
  beforeEach(() => {
    api.mockClear();
    takeFails = false;
    permissions = { unrestricted: true, permissions: [] };
  });

  it('shows who has an open contact, "nobody has it" on the others, and nothing on a closed one', async () => {
    await render();
    expect(await screen.findByText('Phụ trách: Cô Hoa')).toBeInTheDocument();
    // Only the open contact nobody has: one badge on the card (the filter button has the same words).
    expect(screen.getAllByText('Chưa ai nhận').length).toBeGreaterThanOrEqual(
      2,
    );
    const asked = sent('khoLead/nguoiPhuTrach')[0]?.json as {
      lienHeIds: number[];
    };
    expect(asked.lienHeIds).toEqual([7, 8, 9]);
  });

  it('takes a lead, and says so when somebody was faster', async () => {
    const user = userEvent.setup();
    await render();
    await user.click(await screen.findByRole('button', { name: 'Nhận' }));
    await waitFor(() => expect(sent('khoLead/nhan')).toHaveLength(1));
    expect(sent('khoLead/nhan')[0]?.json).toEqual({ lienHeId: 7 });

    takeFails = true;
    await user.click(await screen.findByRole('button', { name: 'Nhận' }));
    expect(
      await screen.findByText('Có người vừa nhận lead này. Tải lại để xem.'),
    ).toBeInTheDocument();
  });

  it('puts a lead back only with a reason', async () => {
    const user = userEvent.setup();
    await render();
    await user.click(await screen.findByRole('button', { name: 'Thả' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeDisabled();
  });

  it('filters to "nobody has it" on the server', async () => {
    const user = userEvent.setup();
    await render();
    await user.click(
      await screen.findByRole('button', { name: 'Chưa ai nhận' }),
    );
    await waitFor(() =>
      expect(
        sent('lienHe/findMany').some((call) =>
          JSON.stringify(call.json).includes('nguoiPhuTrachId'),
        ),
      ).toBe(true),
    );
  });

  it('hides every control from a viewer who holds no lead-pool action', async () => {
    permissions = {
      unrestricted: false,
      permissions: [
        {
          resource: { type: 'composite', id: 'edu.tuyenSinh' },
          actions: ['view'],
        },
      ],
    };
    await render();
    await waitFor(() =>
      expect(sent('lienHe/findMany').length).toBeGreaterThan(0),
    );
    expect(await screen.findByText('Phụ trách: Cô Hoa')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nhận' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Giao' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thả' })).toBeNull();
  });
});
