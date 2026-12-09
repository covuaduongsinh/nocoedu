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
import NhacViecPage from '../../client/pages/settings/nhac-viec.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D2-08: the page lists the kinds with their rules, saves a rule as typed and previews counts only.
const getSession = vi.fn(async () => ({ data: null }));
const rows = [
  {
    loai: 'tuyen_sinh',
    batDat: true,
    mocNgay: [0],
    coMoc: true,
    nguoiNhan: ['edu_quan_tri'],
    macDinh: true,
  },
  {
    loai: 'hoc_phi',
    batDat: true,
    mocNgay: [0],
    coMoc: false,
    nguoiNhan: ['edu_quan_tri', 'edu_ke_toan'],
    macDinh: true,
  },
];
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'luatNhac/danhSach')
    return {
      data: {
        rows,
        nguoiNhanChoPhep: ['edu_quan_tri', 'edu_ke_toan', 'edu_quan_ly_co_so'],
      },
    };
  if (path === 'luatNhac/luu') return { data: rows[0] };
  if (path === 'luatNhac/xemTruoc')
    return {
      data: {
        slots: [
          { moc: 1, branches: [{ coSoId: 1, coSo: 'Cơ sở A', count: 2 }] },
        ],
      },
    };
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

describe('the reminder rules page', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows both kinds, saves the days as numbers and previews counts only', async () => {
    await render(<NhacViecPage />);
    expect(
      await screen.findByText('Liên hệ tuyển sinh đến hạn gọi lại'),
    ).toBeTruthy();
    expect(screen.getByText('Học viên cần thu học phí')).toBeTruthy();
    // Only the admissions reminder has days before a due day.
    expect(screen.getAllByLabelText('Mốc ngày trước hạn')).toHaveLength(1);

    const days = screen.getByLabelText('Mốc ngày trước hạn');
    await userEvent.clear(days);
    await userEvent.type(days, '1, 0');
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Xem trước hôm nay' })[0]!,
    );
    expect(await screen.findByText(/Cơ sở A \(2\)/)).toBeTruthy();
    expect(callsTo('luatNhac/xemTruoc')[0]!.json).toMatchObject({
      loai: 'tuyen_sinh',
      mocNgay: [1, 0],
    });

    await userEvent.click(screen.getAllByRole('button', { name: 'Lưu' })[0]!);
    await waitFor(() => expect(callsTo('luatNhac/luu')).toHaveLength(1));
    expect(callsTo('luatNhac/luu')[0]!.json).toMatchObject({
      loai: 'tuyen_sinh',
      batDat: true,
      mocNgay: [1, 0],
      nguoiNhan: ['edu_quan_tri'],
    });
  });
});
