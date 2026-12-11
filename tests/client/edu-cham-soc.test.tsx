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
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CareLogButton } from '../../client/pages/edu/tuong-tac/cham-soc.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

let permissions: AuthorizationSnapshot;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: permissions };
  if (path === '/tuongTac/danhSach' || path === 'tuongTac/danhSach')
    return {
      data: {
        total: 1,
        rows: [
          {
            id: 1,
            ngay: '2026-12-01',
            kenh: 'zalo',
            ketQua: 'hen_lai',
            loai: 'cham_soc',
            noiDung: 'Hẹn gọi lại cuối tuần.',
            henLai: '2026-12-06',
          },
        ],
      },
    };
  if (path === '/tuongTac/ghi' || path === 'tuongTac/ghi')
    return { data: { id: 2 } };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route
          path='/x'
          element={
            <CareLogButton subject={{ lienHeId: 7 }} name='Phụ huynh Mẫu' />
          }
        />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/x',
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

describe('care log', () => {
  beforeEach(() => {
    api.mockClear();
    permissions = { unrestricted: true, permissions: [] };
  });

  it('shows the history and records a talk with the channel and the outcome tapped', async () => {
    await render();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Chăm sóc' }),
    );
    expect(await screen.findByText('Hẹn gọi lại cuối tuần.')).toBeTruthy();
    await userEvent.click(screen.getByTestId('kenh-zalo'));
    await userEvent.click(screen.getByTestId('ket-qua-tu_choi'));
    await userEvent.selectOptions(
      screen.getByLabelText(/Lý do không chốt/u),
      'hoc_phi',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ghi nhận' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          json: expect.objectContaining({
            lienHeId: 7,
            kenh: 'zalo',
            ketQua: 'tu_choi',
            lyDoKhongChot: 'hoc_phi',
            loai: 'cham_soc',
          }),
        }),
      ),
    );
  });

  it('shows nothing to somebody who may not view the log', async () => {
    permissions = { unrestricted: false, permissions: [] };
    await render();
    await waitFor(() => expect(api).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Chăm sóc' })).toBeNull();
  });
});
