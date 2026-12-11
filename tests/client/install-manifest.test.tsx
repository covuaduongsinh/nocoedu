import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useInstallManifest } from '../../client/layouts/use-install-manifest.js';

const manifest = () =>
  document.head.querySelector<HTMLLinkElement>('link[rel="manifest"]');

describe('the install manifest', () => {
  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('is there while the signed-in shell is, next to the icon, and gone after', () => {
    document.head.innerHTML =
      '<link rel="icon" type="image/svg+xml" href="/main/assets/favicon.svg">';
    const { unmount } = renderHook(() => useInstallManifest());
    expect(new URL(manifest()!.href).pathname).toBe(
      '/main/assets/pwa-manifest.json',
    );
    unmount();
    expect(manifest()).toBeNull();
  });
});
