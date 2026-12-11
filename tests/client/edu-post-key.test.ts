import { ApiClientError, type ApiClient } from '@nocobase/app-client';
import { describe, expect, it, vi } from 'vitest';

import { post } from '../../client/pages/edu/kit.js';

/**
 * Many write routes refuse a request without an `Idempotency-Key` (confirming a payment, writing the cash book,
 * freezing a student…). Every screen sends through `post`, so it is `post` that gives the key.
 */
interface Sent {
  readonly headers?: Record<string, string>;
}

function fakeApi(...outcomes: (Error | undefined)[]) {
  const request = vi.fn(async (_options: Sent) => {
    const outcome = outcomes.shift();
    if (outcome) throw outcome;
    return { data: {} };
  });
  const keyOf = (call: number): string | undefined =>
    request.mock.calls[call]?.[0].headers?.['Idempotency-Key'];
  return { api: { request } as unknown as ApiClient, keyOf };
}

const refusal = (status: number): ApiClientError =>
  new ApiClientError('refused', { status, method: 'POST', url: '/x' });

describe('post', () => {
  it('sends a key the server accepts, a new one for each action', async () => {
    const { api, keyOf } = fakeApi();
    await post(api, '/soQuy/ghi', { soTien: 1 });
    await post(api, '/soQuy/ghi', { soTien: 1 });
    expect(keyOf(0)).toMatch(/^\d{13}\.[0-9a-f-]{36}$/u);
    expect(keyOf(1)).not.toBe(keyOf(0));
  });

  it('keeps the key while the outcome is unknown, so pressing again cannot write twice', async () => {
    const { api, keyOf } = fakeApi(new TypeError('network'), refusal(502));
    const body = { goiHocId: 7, soTien: 2 };
    await expect(post(api, '/thanhToan/ghiNhan', body)).rejects.toThrow();
    await expect(post(api, '/thanhToan/ghiNhan', body)).rejects.toThrow();
    await post(api, '/thanhToan/ghiNhan', body);
    expect(keyOf(0)).toBeTruthy();
    expect(keyOf(1)).toBe(keyOf(0));
    expect(keyOf(2)).toBe(keyOf(0));
  });

  it('gives a new key after the server has said no, and for different content', async () => {
    const { api, keyOf } = fakeApi(refusal(400), new TypeError('network'));
    await expect(post(api, '/baoLuu/tao', { id: 1 })).rejects.toThrow();
    await expect(post(api, '/baoLuu/tao', { id: 1 })).rejects.toThrow();
    await post(api, '/baoLuu/tao', { id: 2 });
    expect(keyOf(1)).not.toBe(keyOf(0));
    expect(keyOf(2)).not.toBe(keyOf(1));
  });
});
