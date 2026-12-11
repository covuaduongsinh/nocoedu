import {
  AuthenticationProvider,
  authenticationClientToken,
} from '@nocobase/app-plugin-authentication/client';
import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CertificatePrint } from '../../client/pages/edu/chung-nhan/phieu.js';
import CertificateLookupPage from '../../client/pages/xac-thuc.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D4-06: the public lookup `/xac-thuc` and the printed certificate. Every name is made up.
const certificate = {
  ma: 'ABCDE-FGH23',
  ten: 'N. M. An',
  tuCap: 'tot',
  denCap: 'ma',
  ngayLenCap: '2027-04-01',
  ngayCap: '2027-04-03',
  trangThai: 'hieu_luc',
};
const failure = (status: number, reason: string) =>
  Response.json({ error: { status: 'X', reason, message: 'no' } }, { status });

let lookupAnswer: () => Response | object;
const api = vi.fn(({ path }: ApiCall) => {
  if (path === 'chungNhan/traCuu') return lookupAnswer();
  if (path === 'chungNhan/xem')
    return {
      data: {
        ...certificate,
        urlTraCuu: 'https://example.test/xac-thuc#ABCDE-FGH23',
      },
    };
  return new Response(null, { status: 404 });
});
const lookups = () =>
  api.mock.calls
    .map(([call]) => call)
    .filter((call) => call.path === 'chungNhan/traCuu');
const getSession = vi.fn(async () => ({ data: null }));

const render = (element: React.ReactElement, route = '/xac-thuc') =>
  renderWithApp(
    <AuthenticationProvider>
      <Routes>
        <Route path='/' element={<p>Trang gốc</p>} />
        <Route path='/xac-thuc' element={element} />
      </Routes>
    </AuthenticationProvider>,
    {
      route,
      namespace: packageMetadata.name,
      namespaces: { [packageMetadata.name]: viVN },
      fetch: answerApi(api),
      services: (app) => {
        app.container.instance(authenticationClientToken, { getSession });
      },
    },
  );

describe('the public lookup of a certificate', () => {
  beforeEach(() => {
    api.mockClear();
    lookupAnswer = () => ({ data: certificate });
  });

  it('looks up the code of the QR and shows the abbreviated name', async () => {
    await render(<CertificateLookupPage />, '/xac-thuc#ABCDE-FGH23');
    expect(await screen.findByText('Chứng nhận hợp lệ')).toBeInTheDocument();
    expect(screen.getByText('N. M. An')).toBeInTheDocument();
    expect(screen.getByText('Tốt → Mã')).toBeInTheDocument();
    expect(screen.getByText('03/04/2027')).toBeInTheDocument();
    expect(lookups()[0]?.method).toBe('POST');
    expect(lookups()[0]?.json).toEqual({ ma: 'ABCDE-FGH23' });
  });

  it('says a certificate was taken back', async () => {
    lookupAnswer = () => ({
      data: { ...certificate, trangThai: 'da_thu_hoi' },
    });
    await render(<CertificateLookupPage />, '/xac-thuc?ma=ABCDE-FGH23');
    expect(
      await screen.findByText('Chứng nhận này đã bị thu hồi'),
    ).toBeInTheDocument();
  });

  it('takes a typed code and says when there is none', async () => {
    lookupAnswer = () => ({ data: { bat: true } });
    await render(<CertificateLookupPage />);
    await waitFor(() => {
      expect(lookups()).toHaveLength(1);
    });
    lookupAnswer = () => failure(404, 'EDU_CERT_NOT_FOUND');
    await userEvent.type(screen.getByLabelText('Mã chứng nhận'), 'ZZZZZ-ZZZZZ');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Tra cứu' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không tìm thấy chứng nhận',
    );
    expect(lookups()[1]?.json).toEqual({ ma: 'ZZZZZ-ZZZZZ' });
  });

  it('goes where an unknown address goes while the lookup is off', async () => {
    lookupAnswer = () => failure(404, 'ROUTE_NOT_FOUND');
    await render(<CertificateLookupPage />);
    expect(await screen.findByText('Trang gốc')).toBeInTheDocument();
  });
});

describe('the printed certificate', () => {
  it('carries the abbreviated name, the QR of the lookup address and a blank line for the director', async () => {
    const print = vi.fn();
    window.print = print;
    await render(
      <CertificatePrint
        certificateId={3}
        onDone={() => undefined}
        onError={() => undefined}
      />,
    );
    expect(await screen.findByText('N. M. An')).toBeInTheDocument();
    expect(screen.getByText('Giám đốc')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { hidden: true }).getAttribute('data-qr-value'),
    ).toBe('https://example.test/xac-thuc#ABCDE-FGH23');
    expect(screen.getByText('Mã: ABCDE-FGH23')).toBeInTheDocument();
    await waitFor(() => {
      expect(print).toHaveBeenCalled();
    });
  });
});
