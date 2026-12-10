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
import ChoXepLopPage from '../../client/pages/edu/cho-xep-lop.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// L4-3: the page shows the waiting list of the server with its source, and places a student in a class of his branch.
const getSession = vi.fn(async () => ({ data: null }));
const list = {
  tong: 2,
  rows: [
    {
      id: 5,
      ma: 'HS-5',
      hoTen: 'Bé An',
      levelKey: 'tot',
      coSoId: 1,
      nguon: 'lead_chot',
      ngayVaoCho: '2027-02-02',
      ghiChu: null,
    },
    {
      id: 6,
      ma: 'HS-6',
      hoTen: 'Bé Bình',
      levelKey: 'ma',
      coSoId: 1,
      nguon: null,
      ngayVaoCho: null,
      ghiChu: null,
    },
  ],
};
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'choXepLop/danhSach') return { data: list };
  if (path === 'coSo/findMany') return { data: [{ id: 1, ten: 'Cơ sở A' }] };
  if (path === 'lop/findMany')
    return {
      data: [
        { id: 11, ten: 'Lớp Tốt 1', coSoId: 1 },
        { id: 12, ten: 'Lớp ở cơ sở khác', coSoId: 2 },
      ],
    };
  if (path === 'choXepLop/xepLop') return { data: { hocVienId: 5, lopId: 11 } };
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

describe('the waiting list', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows where each student came from, and places one in a class of his own branch', async () => {
    await render(<ChoXepLopPage />);
    expect(await screen.findByText('Bé An (HS-5)')).toBeTruthy();
    expect(screen.getByText('Lead chốt từ NocoCRM')).toBeTruthy();
    // A student that was waiting before the list existed has an unknown source.
    expect(screen.getByText('Không rõ')).toBeTruthy();
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'Xếp lớp' }))[0]!,
    );
    const select = await screen.findByLabelText('Lớp');
    // Only the class of the same branch is offered.
    expect(screen.queryByText('Lớp ở cơ sở khác')).toBeNull();
    await userEvent.selectOptions(select, '11');
    const submit = await screen.findAllByRole('button', { name: 'Xếp lớp' });
    await userEvent.click(submit[submit.length - 1]!);
    await waitFor(() => expect(callsTo('choXepLop/xepLop')).toHaveLength(1));
    expect(callsTo('choXepLop/xepLop')[0]!.json).toEqual({
      hocVienId: 5,
      lopId: 11,
    });
  });
});
