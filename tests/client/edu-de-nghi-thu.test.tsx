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
import { DemandSection } from '../../client/pages/edu/de-nghi-thu.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D1-09a: the screen shows the demands of the server and confirms one with the method and the day; the amount is the server's.
const getSession = vi.fn(async () => ({ data: null }));
const list = {
  tong: 1,
  rows: [
    {
      id: 7,
      ma: 'DN-2027-00001',
      hocVienId: 1,
      tenGoi: 'Gói 40 buổi',
      dotThu: 1,
      soTien: 3_000_000,
      hanNop: null,
      noiDungCk: 'HP HS-A DN-2027-00001',
      trangThai: 'mo',
      quaHan: false,
    },
  ],
};
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'deNghiThu/danhSach') return { data: list };
  if (path === 'deNghiThu/xacNhanDaThu') return { data: { id: 7 } };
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

describe('the demands to pay', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('lists the demand with its transfer note and sends the confirmation without an amount', async () => {
    await render(
      <DemandSection studentId='1' reloadKey={0} onChanged={() => undefined} />,
    );
    expect(await screen.findByText('DN-2027-00001')).toBeTruthy();
    expect(screen.getByText('HP HS-A DN-2027-00001')).toBeTruthy();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Xác nhận đã thu' }),
    );
    const submit = await screen.findAllByRole('button', {
      name: 'Xác nhận đã thu',
    });
    await userEvent.click(submit[submit.length - 1]!);
    await waitFor(() =>
      expect(callsTo('deNghiThu/xacNhanDaThu')).toHaveLength(1),
    );
    const sent = callsTo('deNghiThu/xacNhanDaThu')[0]!.json as Record<
      string,
      unknown
    >;
    expect(sent).toMatchObject({ id: 7, hinhThuc: 'chuyen_khoan' });
    expect(sent).not.toHaveProperty('soTien');
  });
});
