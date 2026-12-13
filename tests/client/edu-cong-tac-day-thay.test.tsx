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
import {
  ClassRatesPanel,
  TierBadge,
} from '../../client/pages/edu/thu-lao-rieng.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// E-06 PR2: the substitute switch on the class page and the substitute mark on a pay line. The server decides who may
// turn it; the screen shows it, sends it and reads it again. Names are made up.
const getSession = vi.fn(async () => ({ data: null }));
let unrestricted = true;
let on = false;
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted, permissions: [] } };
  if (path === 'thuLaoRieng/lop')
    return {
      data: {
        lopId: 3,
        dayThayTheoLop: on,
        hlvLop: 'u1',
        hlv: [{ userId: 'u1', ten: 'HLV Mẫu Một' }],
        moc: [],
      },
    };
  if (path === 'thuLaoRieng/lop/dayThay') {
    on = Boolean((json as { bat: boolean }).bat);
    return { data: { lopId: 3, bat: on } };
  }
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

describe('the substitute switch of a class', () => {
  beforeEach(() => {
    api.mockClear();
    unrestricted = true;
    on = false;
  });

  it('shows the switch off with what it means, and turns it on for the administrator', async () => {
    await render(<ClassRatesPanel lopId={3} />);
    const toggle = await screen.findByRole('switch', {
      name: 'Người dạy thay ăn mức riêng của lớp',
    });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Đang tắt')).toBeInTheDocument();
    expect(
      screen.getByText(/ăn mức của chính họ/u, { exact: false }),
    ).toBeInTheDocument();

    await userEvent.click(toggle);
    await waitFor(() =>
      expect(callsTo('thuLaoRieng/lop/dayThay')).toHaveLength(1),
    );
    expect(callsTo('thuLaoRieng/lop/dayThay')[0]?.json).toEqual({
      lopId: 3,
      bat: true,
    });
    expect(await screen.findByText('Đang bật')).toBeInTheDocument();
    expect(
      screen.getByText(/mức của HLV chính lớp/u, { exact: false }),
    ).toBeInTheDocument();
  });

  it('is shown but cannot be turned without the permission to manage pay', async () => {
    unrestricted = false;
    await render(<ClassRatesPanel lopId={3} />);
    const toggle = await screen.findByRole('switch', {
      name: 'Người dạy thay ăn mức riêng của lớp',
    });
    await waitFor(() =>
      expect(toggle).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(callsTo('thuLaoRieng/lop/dayThay')).toHaveLength(0);
  });

  it('marks a pay line paid at the main coach class rate', async () => {
    await render(
      <>
        <TierBadge bac='lop' dayThay />
        <TierBadge bac='hoSo' />
      </>,
    );
    expect(await screen.findByText('Mức riêng lớp')).toBeInTheDocument();
    expect(
      screen.getByText('dạy thay, theo mức HLV chính của lớp'),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/dạy thay/u)).toHaveLength(1);
  });
});
