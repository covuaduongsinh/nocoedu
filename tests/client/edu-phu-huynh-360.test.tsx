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
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import viVN from '../../client/locales/vi-VN.js';
import PhuHuynhPage from '../../client/pages/edu/phu-huynh.js';
import { FamilyRiskButton } from '../../client/pages/edu/phu-huynh-360.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D2-12: the family file shows the score and a reason for every point.
const getSession = vi.fn(async () => ({ data: null }));
const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'phuHuynh/hoSo360')
    return {
      data: {
        diem: 45,
        muc: 'trung_binh',
        giaiDoan: 'dang_hoc',
        lyDo: [
          { ma: 'vang_nhieu', diem: 30, so: 4 },
          { ma: 'lau_khong_cham_soc', diem: 25, so: null },
        ],
        con: [{ id: 1, ma: 'HS-1', hoTen: 'Bé Mẫu', soBuoiConLai: 8, vang: 4 }],
        ngayGoiGanNhat: null,
        thieu: ['phan_anh'],
      },
    };
  if (path === 'phuHuynh/count') return { data: 1 };
  if (path === 'phuHuynh/findMany')
    return {
      data: [
        {
          id: 7,
          ma: 'PH00007',
          hoTen: 'Phụ huynh Mẫu 07',
          soDienThoai: '0900000007',
          zalo: null,
        },
      ],
    };
  if (path === 'phuHuynh/ruiRo')
    return {
      data: {
        rows: [
          {
            phuHuynhId: 7,
            ma: 'PH00007',
            hoTen: 'Phụ huynh Mẫu 07',
            diem: 55,
            muc: 'trung_binh',
            lyDo: ['vang_nhieu', 'lau_khong_cham_soc'],
          },
        ],
        tong: 1,
        thieu: [],
      },
    };
  return new Response(null, { status: 404 });
});

async function render(ui: ReactElement) {
  await renderWithApp(<AuthenticationProvider>{ui}</AuthenticationProvider>, {
    namespace: packageMetadata.name,
    namespaces: { [packageMetadata.name]: viVN },
    fetch: answerApi(api),
    services: (app) => {
      app.container.instance(authenticationClientToken, { getSession });
      app.container.singleton(
        authorizationClientToken,
        (resolver) => new AuthorizationClient(resolver.resolve(apiClientToken)),
      );
    },
  });
}

describe('the family file', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows the score, why, and what the caller could not read', async () => {
    await render(<FamilyRiskButton phuHuynhId={7} name='Phụ huynh Mẫu' />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Rủi ro' }),
    );
    expect(await screen.findByText('45')).toBeTruthy();
    expect(
      screen.getByText('Con vắng 4 buổi trong 30 ngày (+30)'),
    ).toBeTruthy();
    expect(screen.getByText('Chưa ai từng gọi gia đình (+25)')).toBeTruthy();
    expect(
      screen.getByText(
        'Bạn không có quyền xem phản ánh, nên điểm chưa tính phần này.',
      ),
    ).toBeTruthy();
    expect(api.mock.calls.map(([call]) => call.json)).toContainEqual({
      phuHuynhId: 7,
    });
  });
});

describe('the parents list', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('shows the risk of each family and lists those that need attention', async () => {
    await render(<PhuHuynhPage />);
    expect(await screen.findByText('Trung bình (55)')).toBeTruthy();
    expect(api.mock.calls.map(([call]) => call.json)).toContainEqual({
      phuHuynhIds: [7],
    });
    await userEvent.click(screen.getByRole('button', { name: 'Cần quan tâm' }));
    expect(await screen.findByText('Vắng nhiều, Lâu không gọi')).toBeTruthy();
  });
});
