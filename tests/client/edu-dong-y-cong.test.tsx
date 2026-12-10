import {
  answerApi,
  renderWithApp,
  type ApiCall,
} from '@nocobase/app-testing/client';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ParentConsents } from '../../client/pages/edu/cong-phu-huynh/consent-block.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };
import { DIEU_KHOAN_DONG_Y } from '../../server/edu/dieu-khoan.js';

/**
 * The consent block of a child in the parent portal (D4-07). The test application runs in English, so the terms shown are
 * the English translation (with the Vietnamese text one tap away); the buttons come from the Vietnamese copy loaded here.
 */
const VERSION = 'dong-y-thu';

const page = (states: Record<string, string> = {}, canTreDongY = true) => ({
  data: {
    phienBan: VERSION,
    canTreDongY,
    dieuKhoan: DIEU_KHOAN_DONG_Y,
    mucDich: ['hoc_tap', 'anh_video', 'xep_hang_cong_khai'].map((mucDich) => ({
      mucDich,
      trangThai: states[mucDich] ?? 'chua_tra_loi',
      ngay: states[mucDich] ? '2027-01-05' : null,
    })),
  },
});

let readAnswer: () => Response | object;
let writeAnswer: () => Response | object;
const api = vi.fn(({ path }: ApiCall) => {
  if (path === 'congPhuHuynh/dongY') return readAnswer();
  if (path.startsWith('congPhuHuynh/dongY/')) return writeAnswer();
  return new Response(null, { status: 404 });
});
const calls = (path: string) =>
  api.mock.calls.map(([call]) => call).filter((call) => call.path === path);

const render = () =>
  renderWithApp(<ParentConsents hocVienId={1} />, {
    namespace: packageMetadata.name,
    namespaces: { [packageMetadata.name]: viVN },
    fetch: answerApi(api),
  });

const item = (name: string) => screen.findByRole('listitem', { name });

describe('the consents of a child in the parent portal', () => {
  beforeEach(() => {
    api.mockClear();
    readAnswer = () => page();
    writeAnswer = () => page({ hoc_tap: 'dong_y' });
  });

  it('lets a parent agree only after the child agreed, and sends the version that was read', async () => {
    const user = userEvent.setup();
    await render();
    const lessons = await item('Running the lessons');
    expect(lessons).toHaveTextContent('Chưa trả lời.');
    const agree = within(lessons).getByRole('button', { name: 'Đồng ý' });
    expect(agree).toBeDisabled();
    await user.click(within(lessons).getByRole('checkbox'));
    await user.click(agree);
    expect(
      await within(lessons).findByText('Đã đồng ý ngày 05/01/2027.'),
    ).toBeInTheDocument();
    expect(calls('congPhuHuynh/dongY/ghiNhan')[0]?.json).toEqual({
      hocVienId: 1,
      mucDich: 'hoc_tap',
      dongY: true,
      treDongY: true,
      phienBan: VERSION,
    });
  });

  it('asks no child under 7, declines without a box, and withdraws', async () => {
    readAnswer = () => page({ anh_video: 'dong_y' }, false);
    writeAnswer = () => page({ anh_video: 'da_rut' }, false);
    const user = userEvent.setup();
    await render();
    const photos = await item('Photos and videos');
    expect(screen.queryByRole('checkbox')).toBeNull();
    await user.click(
      within(photos).getByRole('button', { name: 'Rút lại đồng ý' }),
    );
    expect(
      await within(photos).findByText('Đã rút lại ngày 05/01/2027.'),
    ).toBeInTheDocument();
    expect(calls('congPhuHuynh/dongY/rutLai')[0]?.json).toEqual({
      hocVienId: 1,
      mucDich: 'anh_video',
    });
  });

  it('reads the terms again when they changed while the page was open', async () => {
    writeAnswer = () =>
      Response.json(
        {
          error: {
            status: 'INVALID_ARGUMENT',
            reason: 'EDU_CONSENT_TERMS_VERSION',
            message: 'no',
          },
        },
        { status: 400 },
      );
    const user = userEvent.setup();
    await render();
    const lessons = await item('Running the lessons');
    await user.click(
      within(lessons).getByRole('button', { name: 'Không đồng ý' }),
    );
    expect(
      await screen.findByText(/Điều khoản đồng ý vừa được cập nhật/u),
    ).toBeInTheDocument();
    expect(calls('congPhuHuynh/dongY')).toHaveLength(2);
  });
});
