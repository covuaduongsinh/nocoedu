import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ParentRenewalRequest } from '../../client/pages/edu/cong-phu-huynh/renewal-block.js';
import { RenewalQueue } from '../../client/pages/edu/hoc-phi-gia-han.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

// D4-05: the renewal request on the page of a child in the portal, and the queue of the staff. Every name is made up.
let stateAnswer: () => Response | object;
let sendAnswer: () => Response | object;
const api = vi.fn(({ path }: ApiCall) => {
  if (path === 'congPhuHuynh/giaHan/xem') return stateAnswer();
  if (path === 'congPhuHuynh/giaHan') return sendAnswer();
  if (path === 'giaHan/danhSach')
    return {
      data: {
        tong: 1,
        yeuCau: [
          {
            id: 4,
            hocVienId: 7,
            ma: 'HS7',
            hoTen: 'Học viên Mẫu 01',
            soBuoiConLai: 1,
            ngayGui: '2027-04-02',
          },
        ],
      },
    };
  if (path === 'giaHan/xuLy') return { data: { id: 4 } };
  return new Response(null, { status: 404 });
});
const calls = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

const render = (element: React.ReactElement) =>
  renderWithApp(element, {
    namespace: packageMetadata.name,
    namespaces: { [packageMetadata.name]: viVN },
    fetch: answerApi(api),
  });

describe('the renewal request in the parent portal', () => {
  beforeEach(() => {
    api.mockClear();
    stateAnswer = () => ({
      data: { denHan: true, dangCho: null, daTraLoi: null },
    });
    sendAnswer = () => ({
      data: { denHan: true, dangCho: '2027-04-02', daTraLoi: null },
    });
  });

  it('sends the request of this child once and says it was sent, with no money anywhere', async () => {
    render(<ParentRenewalRequest hocVienId={1} />);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Đề nghị gia hạn' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('02/04/2027');
    expect(
      screen.queryByRole('button', { name: 'Đề nghị gia hạn' }),
    ).not.toBeInTheDocument();
    expect(calls('congPhuHuynh/giaHan').map((call) => call.json)).toEqual([
      { hocVienId: 1 },
    ]);
    expect(document.body.textContent).not.toMatch(/₫|đồng|VND|học phí/iu);
  });

  it.each([
    ['the child is not due', { denHan: false, dangCho: null, daTraLoi: null }],
    [
      'the centre answered recently',
      { denHan: true, dangCho: null, daTraLoi: '2027-04-02' },
    ],
  ])('shows nothing when %s', async (_, data) => {
    stateAnswer = () => ({ data });
    render(<ParentRenewalRequest hocVienId={1} />);
    await waitFor(() => {
      expect(calls('congPhuHuynh/giaHan/xem')).toHaveLength(1);
    });
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });
});

describe('the queue of renewal requests of the staff', () => {
  beforeEach(() => {
    api.mockClear();
  });

  it('records the answer to a request', async () => {
    const onChanged = vi.fn();
    render(
      <RenewalQueue
        canProcess
        reloadKey={0}
        onChanged={onChanged}
        onServe={() => undefined}
      />,
    );
    expect(
      await screen.findByRole('link', { name: 'Học viên Mẫu 01 (HS7)' }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Đã nhận gia hạn' }),
    );
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalled();
    });
    expect(calls('giaHan/xuLy')[0]?.json).toEqual({
      id: 4,
      ketQua: 'da_duyet',
    });
  });
});
