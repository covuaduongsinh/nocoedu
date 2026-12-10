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
import { OpenComplaintLabel } from '../../client/pages/edu/phan-anh-nhan.js';
import PhanAnhPage from '../../client/pages/edu/phan-anh.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D2-07: the complaints screen asks the server for the tab it shows, and the label on a student file appears only while
// a complaint is open. Every figure is made up.
const getSession = vi.fn(async () => ({ data: null }));
let openOfStudent = 1;
const api = vi.fn(({ method, path, json }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'phanAnh/danhSach') {
    const input = (json ?? {}) as { hocVienId?: number };
    if (input.hocVienId)
      return { data: { rows: [], total: openOfStudent, quaHan: 0 } };
    return {
      data: {
        rows: [
          {
            id: 7,
            ma: 'PA00007',
            mucDo: 'nghiem_trong',
            trangThai: 'moi',
            kenh: 'goi',
            noiDung: 'Lớp đổi giờ không báo.',
            hanXuLy: '2027-01-03T00:00:00Z',
            quaHan: true,
          },
        ],
        total: 1,
        quaHan: 1,
      },
    };
  }
  return new Response(null, { status: 404 });
});
const listCalls = () =>
  api.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === 'phanAnh/danhSach');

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

describe('the complaints screen', () => {
  beforeEach(() => {
    api.mockClear();
    openOfStudent = 1;
  });

  it('lists the open complaints and asks for the overdue ones on that tab', async () => {
    await render(<PhanAnhPage />);
    expect((await screen.findAllByText('PA00007')).length).toBeGreaterThan(0);
    expect(listCalls()[0]!.json).toMatchObject({ trangThai: 'mo' });
    await userEvent.click(
      await screen.findByRole('button', { name: /Quá hạn/ }),
    );
    await waitFor(() =>
      expect(listCalls().at(-1)!.json).toMatchObject({
        trangThai: 'mo',
        quaHan: true,
      }),
    );
  });

  it('labels a student with an open complaint, and not one without', async () => {
    await render(<OpenComplaintLabel hocVienId={4} />);
    expect(await screen.findByText('Có phản ánh đang mở')).toBeTruthy();
    expect(listCalls().at(-1)!.json).toMatchObject({
      trangThai: 'mo',
      hocVienId: 4,
    });
  });

  it('shows nothing when no complaint is open', async () => {
    openOfStudent = 0;
    await render(<OpenComplaintLabel hocVienId={4} />);
    await waitFor(() => expect(listCalls()).toHaveLength(1));
    expect(screen.queryByText('Có phản ánh đang mở')).toBeNull();
  });
});
