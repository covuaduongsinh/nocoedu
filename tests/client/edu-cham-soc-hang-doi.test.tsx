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
import { describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import ChamSocHangDoiPage from '../../client/pages/edu/cham-soc-hang-doi.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// V-10: one card for each child, and a family with two children chooses whether a talk counts for both. Names are made up.
const getSession = vi.fn(async () => ({ data: null }));
const item = (id: number, tinHieu: string, ten: string) => ({
  khoa: `${tinHieu}:hocVien:${id}`,
  tinHieu,
  loai: 'hocVien',
  id,
  ngay: '2027-01-05',
  hanChot: null,
  quaHanGio: 0,
  diem: 60,
  ten,
  soDienThoai: null,
  phuHuynhId: 77,
});
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'chamSoc/homNay')
    return {
      data: {
        ngay: '2027-01-10',
        dem: { tong: 3, quaHan: 0 },
        muc: [
          item(1, 'vang_nhieu', 'Bé Mẫu Một'),
          item(2, 'hv_moi', 'Bé Mẫu Hai'),
          item(1, 'sap_het_buoi', 'Bé Mẫu Một'),
        ],
      },
    };
  if (path === 'chamSoc/dem')
    return {
      data: { tong: 3, quaHan: 0, slaTuan: { tong: 0, dungHan: 0 } },
    };
  if (path === 'tuongTac/danhSach') return { data: { rows: [], total: 0 } };
  if (path === 'tuongTac/ghi') return { data: { id: 1 } };
  return new Response(null, { status: 404 });
});
const logged = () =>
  api.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === 'tuongTac/ghi')
    .map((call) => call.json as Record<string, unknown>);

describe('the care queue', () => {
  it('shows one card for each child and records a talk for one child unless the family box is ticked', async () => {
    await renderWithApp(
      <AuthenticationProvider>
        <ChamSocHangDoiPage />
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
    expect(await screen.findAllByText('Bé Mẫu Một')).toHaveLength(1);
    const [open] = await screen.findAllByRole('button', { name: 'Chăm sóc' });
    await userEvent.click(open!);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Ghi nhận' }),
    );
    await waitFor(() => expect(logged()).toHaveLength(1));
    expect(logged()[0]).toMatchObject({ phuHuynhId: 77, hocVienId: 1 });

    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Ghi nhận' }));
    await waitFor(() => expect(logged()).toHaveLength(2));
    expect(logged()[1]).toMatchObject({ phuHuynhId: 77 });
    expect(logged()[1]).not.toHaveProperty('hocVienId');
  });
});
