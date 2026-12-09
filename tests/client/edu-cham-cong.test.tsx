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
import { WorkSection } from '../../client/pages/edu/cham-cong.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// L5-1: the screen shows the work worked out by the server and only collects a manual row; the rate is the server's.
const getSession = vi.fn(async () => ({ data: null }));
const month = {
  truocKyLuong: false,
  batDauTu: '2027-01',
  rows: [
    {
      userId: 'u1',
      ten: 'HLV An',
      soBuoiChinh: 3,
      soBuoiTroGiang: 1,
      chinhTayChinh: 0,
      chinhTayTroGiang: 0,
      tienChinhTay: 0,
      tong: 510_000,
    },
  ],
  chinhTay: [],
  tong: 510_000,
};
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'chamCong/thang') return { data: month };
  if (path === 'chamCong/chinhTay') return { data: { id: 1 } };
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

describe('the work of the coaches for a month', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows the sessions per coach and sends a manual row with its reason', async () => {
    await render(<WorkSection />);
    expect(await screen.findByText('HLV An')).toBeTruthy();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Chỉnh công' }),
    );
    await userEvent.type(await screen.findByLabelText('Số buổi'), '2');
    await userEvent.selectOptions(screen.getByLabelText('Lý do'), 'doi_soat');
    await userEvent.click(screen.getByRole('button', { name: 'Ghi' }));
    await waitFor(() => expect(callsTo('chamCong/chinhTay')).toHaveLength(1));
    const sent = callsTo('chamCong/chinhTay')[0]!.json as Record<
      string,
      unknown
    >;
    expect(sent).toMatchObject({
      userId: 'u1',
      soBuoi: 2,
      vaiTro: 'chinh',
      lyDo: 'doi_soat',
    });
    expect(sent).not.toHaveProperty('donGia');
  });
});
