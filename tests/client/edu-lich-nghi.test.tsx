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

import { todayVn } from '../../client/pages/edu/kit.js';
import LichNghiPage from '../../client/pages/edu/lich-nghi.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
let startsOn = '2999-01-01';
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === 'lichNghi/danhSach')
    return {
      data: [
        {
          id: 3,
          tuNgay: startsOn,
          denNgay: '2999-01-03',
          coSoId: null,
          lyDo: 'Nghỉ Tết mẫu',
          trangThai: 'hieu_luc',
        },
      ],
    };
  if (path === 'coSo/findMany') return { data: [{ id: 1, ten: 'Cơ sở Mẫu' }] };
  if (path === 'lichNghi/tao')
    return {
      data: {
        id: (json as { xemTruoc?: boolean }).xemTruoc ? null : 4,
        soBuoi: 6,
        soLop: 4,
        daDiemDanh:
          (json as { tuNgay: string }).tuNgay === '2999-03-01'
            ? [{ ngay: '2999-03-01', gioBatDau: '17:30', tenLop: 'Lớp Mẫu' }]
            : [],
      },
    };
  if (path === 'lichNghi/huy') return { data: { id: 3 } };
  return new Response(null, { status: 404 });
});

const open = () =>
  renderWithApp(
    <AuthenticationProvider>
      <LichNghiPage />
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

const calls = (path: string) =>
  api.mock.calls
    .filter(([request]) => request.path === path)
    .map(([request]) => request.json);

describe('holiday page', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_EDU_SCHEDULE_CHANGES_OPEN_FROM', '2000-01-01');
    api.mockClear();
    startsOn = '2999-01-01';
    permissions = { unrestricted: true, permissions: [] };
  });

  it('lists holidays and offers no change without the permission', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await open();
    expect(await screen.findByText('Nghỉ Tết mẫu')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Thêm ngày nghỉ/u }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Hủy lịch nghỉ' }),
    ).not.toBeInTheDocument();
  });

  it('offers no change before the calendar opens, even to an administrator', async () => {
    vi.stubEnv('VITE_EDU_SCHEDULE_CHANGES_OPEN_FROM', '2999-01-01');
    await open();
    expect(await screen.findByText('Nghỉ Tết mẫu')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Thêm ngày nghỉ/u }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Hủy lịch nghỉ' }),
    ).not.toBeInTheDocument();
  });

  it('previews what a holiday closes, then saves it', async () => {
    await open();
    await userEvent.click(
      await screen.findByRole('button', { name: /Thêm ngày nghỉ/u }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Từ ngày'), '2999-02-01');
    await userEvent.type(dialog.getByLabelText('Đến ngày'), '2999-02-02');
    await userEvent.type(dialog.getByLabelText('Lý do'), 'Nghỉ mẫu');
    expect(await dialog.findByText(/6 buổi của 4 lớp/u)).toBeInTheDocument();
    await userEvent.click(
      dialog.getByRole('button', { name: 'Lưu ngày nghỉ' }),
    );
    await waitFor(() =>
      expect(calls('lichNghi/tao').at(-1)).toEqual({
        tuNgay: '2999-02-01',
        denNgay: '2999-02-02',
        coSoId: null,
        lyDo: 'Nghỉ mẫu',
      }),
    );
  });

  it('offers cancelling a holiday that starts today', async () => {
    startsOn = todayVn();
    await open();
    expect(
      await screen.findByRole('button', { name: 'Hủy lịch nghỉ' }),
    ).toBeInTheDocument();
  });

  it('names the marked sessions that block a holiday', async () => {
    await open();
    await userEvent.click(
      await screen.findByRole('button', { name: /Thêm ngày nghỉ/u }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.type(dialog.getByLabelText('Từ ngày'), '2999-03-01');
    await userEvent.type(dialog.getByLabelText('Đến ngày'), '2999-03-01');
    expect(
      await dialog.findByText('Lớp Mẫu · 2999-03-01 17:30'),
    ).toBeInTheDocument();
  });

  it('cancels a holiday after confirming', async () => {
    await open();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Hủy lịch nghỉ' }),
    );
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(
      dialog.getByRole('button', { name: 'Hủy lịch nghỉ' }),
    );
    await waitFor(() => expect(calls('lichNghi/huy')).toEqual([{ id: 3 }]));
  });
});
