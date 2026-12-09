import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import RegistrationPage from '../../client/pages/dang-ky.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// The public registration page (D2-03b). Every name and phone is made up.

let open = false;
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'tiepNhan/congKhai')
    return {
      data: open
        ? {
            bat: true,
            phienBanDieuKhoan: '2026-12',
            coSo: [{ ma: 'CS-A', ten: 'Cơ sở Mẫu A' }],
          }
        : { bat: false },
    };
  if (method === 'POST' && path === 'tiepNhan/dangKyCongKhai')
    return { data: { ok: true } };
  return new Response(null, { status: 404 });
});

async function render() {
  return renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/dang-ky' element={<RegistrationPage />} />
      </Routes>
    </AuthenticationProvider>,
    {
      route: '/dang-ky',
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
      },
    },
  );
}

describe('public registration page', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('says it is not open while the server keeps it closed, and shows no form', async () => {
    open = false;
    await render();
    expect(await screen.findByText(/chưa mở/u)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gửi/u })).toBeNull();
  });

  it('sends the name, the phone, the branch and the version of the consent only after the box is ticked', async () => {
    open = true;
    const user = userEvent.setup();
    await render();
    const send = await screen.findByRole('button', { name: /Gửi/u });
    expect(send).toBeDisabled();
    await user.type(screen.getByLabelText(/Tên phụ huynh/u), 'Phụ huynh Mẫu');
    await user.type(screen.getByLabelText(/Số điện thoại/u), '0900000001');
    await user.click(screen.getByRole('checkbox'));
    await user.click(send);
    await waitFor(() => expect(screen.getByRole('status')).toBeVisible());
    const call = api.mock.calls
      .map(([c]) => c)
      .find((c) => c.path === 'tiepNhan/dangKyCongKhai');
    expect(call?.json).toEqual({
      hoTen: 'Phụ huynh Mẫu',
      soDienThoai: '0900000001',
      coSoMa: 'CS-A',
      dongY: true,
      phienBanDieuKhoan: '2026-12',
      website: '',
    });
  });
});
