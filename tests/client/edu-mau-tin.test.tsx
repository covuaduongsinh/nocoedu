import { apiClientToken } from '@nocobase/app-client';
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

import { ZaloMessageButton } from '../../client/pages/edu/mau-tin/nut-soan-tin.js';
import viVN from '../../client/locales/vi-VN.js';
import packageMetadata from '../../package.json' with { type: 'json' };

const api = vi.fn(({ method, path }: ApiCall) => {
  if (method === 'GET' && path === 'authorization/permissions')
    return { data: { unrestricted: true, permissions: [] } };
  if (path === 'mauTin/duLieu')
    return { data: { ten: 'Học viên Mẫu', soBuoiConLai: 2 } };
  if (path === 'tuongTac/ghi') return { data: { id: 1 } };
  return new Response(null, { status: 404 });
});

describe('a ready-made Zalo message', () => {
  it('writes nothing when copied, and exactly one talk when marked as sent', async () => {
    const user = userEvent.setup();
    const onSent = vi.fn();
    await renderWithApp(
      <ZaloMessageButton
        hocVienId={5}
        phuHuynhId={9}
        name='Học viên Mẫu'
        templates={['tien_bo', 'hoc_phi']}
        onSent={onSent}
      />,
      {
        namespace: packageMetadata.name,
        namespaces: { [packageMetadata.name]: viVN },
        fetch: answerApi(api),
        services: (app) => {
          app.container.singleton(
            authorizationClientToken,
            (resolver) =>
              new AuthorizationClient(resolver.resolve(apiClientToken)),
          );
        },
      },
    );
    await user.click(
      await screen.findByRole('button', { name: 'Soạn tin Zalo' }),
    );
    // Too little is known to sum up progress, so only the fee message is offered.
    const text = await screen.findByRole('textbox', { name: 'Nội dung tin' });
    expect((text as HTMLTextAreaElement).value).toContain('còn 2 buổi');
    const logged = () =>
      api.mock.calls
        .map(([call]) => call)
        .filter((call) => call.path === 'tuongTac/ghi');
    await user.click(screen.getByRole('button', { name: 'Chép tin' }));
    expect(logged()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Đã gửi' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(logged()).toHaveLength(1);
    expect(logged()[0]?.json).toMatchObject({
      phuHuynhId: 9,
      hocVienId: 5,
      kenh: 'zalo',
      ketQua: 'da_nhan',
      loai: 'nhac_phi',
    });
  });
});
