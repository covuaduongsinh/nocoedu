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
  AdjustButton,
  ReverseDialog,
} from '../../client/pages/edu/hoc-vien-chi-tiet/dieu-chinh.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D1-01: the dialogs only collect the values; the balance and the ledger row are written by the server.
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'soDu/dieuChinh' || path === 'soDu/daoNguoc')
    return { data: { id: 1 } };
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

describe('adjusting the sessions of a student', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('sends the change, the kind and the reason, then reports the change', async () => {
    const onChanged = vi.fn();
    await render(<AdjustButton studentId={7} onChanged={onChanged} />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Điều chỉnh số buổi' }),
    );
    await userEvent.type(await screen.findByLabelText('Số buổi thay đổi'), '3');
    await userEvent.selectOptions(
      screen.getByLabelText('Loại điều chỉnh'),
      'sua_nham',
    );
    await userEvent.type(screen.getByLabelText('Lý do'), 'Điểm danh nhầm');
    await userEvent.click(
      screen.getByRole('button', { name: 'Ghi điều chỉnh' }),
    );
    await waitFor(() => expect(callsTo('soDu/dieuChinh')).toHaveLength(1));
    expect(callsTo('soDu/dieuChinh')[0]!.json).toEqual({
      hocVienId: 7,
      thayDoi: 3,
      loai: 'sua_nham',
      lyDo: 'Điểm danh nhầm',
    });
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it('reverses a row with a reason', async () => {
    const onSaved = vi.fn();
    await render(
      <ReverseDialog rowId={12} onClose={vi.fn()} onSaved={onSaved} />,
    );
    await userEvent.type(await screen.findByLabelText('Lý do'), 'Tặng nhầm');
    await userEvent.click(
      screen.getByRole('button', { name: 'Đảo điều chỉnh' }),
    );
    await waitFor(() => expect(callsTo('soDu/daoNguoc')).toHaveLength(1));
    expect(callsTo('soDu/daoNguoc')[0]!.json).toEqual({
      id: 12,
      lyDo: 'Tặng nhầm',
    });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });
});
