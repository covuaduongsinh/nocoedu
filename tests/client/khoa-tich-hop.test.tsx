// The integration keys page against the real application: Better Auth's API Key client, cookies and the server's own
// `/api/auth/api-key/*`. Nothing about keys is stubbed, so what the page shows is what the server stored. The test
// client is created without `client/config/auth.ts`; Better Auth's path proxy still sends `list` as GET and `create` and
// `delete` as POST, which is what `apiKeyClient()` declares.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import KhoaTichHopPage from '../../client/pages/khoa-tich-hop/index.js';
import { createAuthenticatedClientRenderer } from '../helpers/authenticated-client.js';

const render = createAuthenticatedClientRenderer();

/** jsdom has no media queries: `phone` answers the data table's narrow-screen query. */
function screenWidth(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
}

const withKey = (key: string): RequestInit => ({
  method: 'POST',
  headers: {
    'x-api-key': key,
    'content-type': 'application/json',
    origin: 'http://localhost',
    'idempotency-key': `${Date.now()}.${crypto.randomUUID()}`,
  },
  body: '{}',
});

async function createKey(name: string, days?: string): Promise<string> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Create key' }));
  const form = await screen.findByRole('dialog', {
    name: 'Create an integration key',
  });
  await user.type(within(form).getByLabelText('Purpose / name'), name);
  if (days !== undefined) {
    const input = within(form).getByLabelText('Lifetime (days)');
    await user.clear(input);
    await user.type(input, days);
  }
  await user.click(within(form).getByRole('button', { name: 'Create key' }));
  const created = await screen.findByRole('dialog', { name: 'Key created' });
  const secret = (within(created).getByLabelText('Key') as HTMLInputElement)
    .value;
  expect(secret.length).toBeGreaterThan(20);
  return secret;
}

describe('integration keys page', () => {
  beforeEach(() => screenWidth(false));

  it('creates a key, shows it once, lists it without the key and revokes it', async () => {
    const view = await render(<KhoaTichHopPage />);
    const user = userEvent.setup();
    expect(
      await screen.findByText('You have no integration keys yet.'),
    ).toBeVisible();

    // A name is required, and the lifetime stays within 1–365 days.
    await user.click(screen.getByRole('button', { name: 'Create key' }));
    const form = await screen.findByRole('dialog', {
      name: 'Create an integration key',
    });
    expect(within(form).getByLabelText('Lifetime (days)')).toHaveValue(365);
    await user.click(within(form).getByRole('button', { name: 'Create key' }));
    expect(
      within(form).getByText('Enter the purpose or name of the key.'),
    ).toBeVisible();
    await user.type(within(form).getByLabelText('Purpose / name'), 'x');
    const days = within(form).getByLabelText('Lifetime (days)');
    await user.clear(days);
    await user.type(days, '400');
    await user.click(within(form).getByRole('button', { name: 'Create key' }));
    expect(
      within(form).getByText(
        'The lifetime must be a whole number of days from 1 to 365.',
      ),
    ).toBeVisible();
    await user.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Created: the full key is shown once, with the warning.
    const secret = await createKey('nocofin đọc gói buổi');
    const created = screen.getByRole('dialog', { name: 'Key created' });
    expect(
      within(created).getByText(
        'Copy it now: the key will not be shown again.',
      ),
    ).toBeVisible();
    expect(view.toasts()).toEqual([]);

    // The key authenticates as its owner on a guarded route.
    expect(
      (await view.server.request('/coSo/findMany', withKey(secret))).status,
    ).toBe(200);

    // Closed: the key is gone from the page; the list names it by its first characters only.
    await user.click(
      within(created).getByRole('button', { name: 'I have copied it' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const row = (await screen.findByText('nocofin đọc gói buổi')).closest(
      'tr',
    )!;
    expect(within(row).getByText('Active')).toBeVisible();
    const hint = within(row).getByText(/…$/u).textContent!;
    expect(secret.startsWith(hint.slice(0, -1))).toBe(true);
    expect(hint.length).toBeLessThan(secret.length);
    expect(document.body.innerHTML).not.toContain(secret);
    expect(
      [...document.querySelectorAll('input')].map((input) => input.value),
    ).not.toContain(secret);
    expect(window.location.href).not.toContain(secret);
    expect(JSON.stringify(view.toasts())).not.toContain(secret);

    // Revoked after a confirmation: the list empties and the key is refused with 401.
    await user.click(
      within(row).getByRole('button', {
        name: 'Revoke: nocofin đọc gói buổi',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Revoke' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Revoke the key “nocofin đọc gói buổi”?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Revoke' }));
    expect(
      await screen.findByText('You have no integration keys yet.'),
    ).toBeVisible();
    expect(view.toasts()).toMatchObject([
      { type: 'success', title: 'Revoked the key “nocofin đọc gói buổi”' },
    ]);
    expect(
      (await view.server.request('/coSo/findMany', withKey(secret))).status,
    ).toBe(401);
  });

  it('shows each key as a card on a phone, with never-expiring keys marked', async () => {
    screenWidth(true);
    await render(<KhoaTichHopPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Create key' }));
    const form = await screen.findByRole('dialog', {
      name: 'Create an integration key',
    });
    await user.type(
      within(form).getByLabelText('Purpose / name'),
      'nocofin-service',
    );
    await user.click(
      within(form).getByRole('checkbox', { name: 'Never expires' }),
    );
    expect(within(form).getByLabelText('Lifetime (days)')).toBeDisabled();
    await user.click(within(form).getByRole('button', { name: 'Create key' }));
    const created = await screen.findByRole('dialog', { name: 'Key created' });
    const secret = (within(created).getByLabelText('Key') as HTMLInputElement)
      .value;
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const name = await screen.findByText('nocofin-service');
    expect(document.querySelector('table')).toBeNull();
    const card = name.closest('dl')?.parentElement ?? name.parentElement!;
    expect(within(document.body).getByText('Never')).toBeVisible();
    expect(within(document.body).getByText('Not used yet')).toBeVisible();
    expect(card.textContent).not.toContain(secret);
    expect(document.body.innerHTML).not.toContain(secret);
    expect(
      within(document.body).getByRole('button', {
        name: 'Revoke: nocofin-service',
      }),
    ).toBeVisible();
  });
});
