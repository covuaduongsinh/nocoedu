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
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import { SessionAssistantsDialog } from '../../client/pages/edu/diem-danh/session-assistants.js';
import { Pay } from '../../client/pages/edu/ho-so-gv.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D3-01b: the screens of assistants send who, in which role and why; the rules stay on the server. Names are made up.
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'buoiHoc/troGiang/danhSach')
    return {
      data: [{ id: 1, userId: 'u1', ten: 'HLV Mẫu Một', vaiTro: 'tro_giang' }],
    };
  if (path.startsWith('diemDanh/giaoVien'))
    return { data: [{ id: 'u2', ten: 'HLV Mẫu Hai' }] };
  if (path === 'buoiHoc/troGiang/dat') return { data: { id: 2 } };
  if (path === 'buoiHoc/troGiang/bo') return { data: {} };
  if (path === 'hoSoGv/thuLao')
    return {
      data: {
        rows: [
          {
            userId: 'u1',
            ten: 'HLV Mẫu Một',
            soBuoi: 2,
            thuLaoMotBuoi: 200000,
            tong: 400000,
            soBuoiTroGiang: 3,
            thuLaoTroGiang: null,
            tongTroGiang: 0,
          },
        ],
        tong: 400000,
        tongTroGiang: 0,
      },
    };
  if (path === 'hoSoGv/thuLaoTroGiang') return { data: {} };
  return new Response(null, { status: 404 });
});
const callsTo = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

async function render(element: React.ReactElement): Promise<void> {
  await renderWithApp(
    <AuthenticationProvider>{element}</AuthenticationProvider>,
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
}

describe('assistants of a session', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('lists them, adds one with a role and takes one off', async () => {
    await render(
      <SessionAssistantsDialog
        sessionId={9}
        title='Trợ giảng'
        marked={false}
        onClose={() => undefined}
      />,
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Bỏ HLV Mẫu Một' }),
    );
    await waitFor(() =>
      expect(callsTo('buoiHoc/troGiang/bo')[0]?.json).toEqual({
        buoiHocId: 9,
        userId: 'u1',
      }),
    );
    await screen.findByRole('option', { name: 'HLV Mẫu Hai' });
    await userEvent.selectOptions(screen.getByLabelText(/^Giáo viên/u), 'u2');
    await userEvent.click(screen.getByRole('button', { name: 'Thêm vào ca' }));
    await waitFor(() =>
      expect(callsTo('buoiHoc/troGiang/dat')[0]?.json).toEqual({
        buoiHocId: 9,
        userId: 'u2',
        vaiTro: 'tro_giang',
      }),
    );
  });

  it('sets the pay of one assisted session', async () => {
    await render(<Pay />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Đặt mức trợ giảng' }),
    );
    await userEvent.type(
      await screen.findByLabelText('Thù lao một ca trợ giảng'),
      '80000',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(callsTo('hoSoGv/thuLaoTroGiang')[0]?.json).toEqual({
        userId: 'u1',
        thuLaoTroGiang: 80000,
      }),
    );
  });
});
