import { useEffect } from 'react';

/**
 * Lets the application be added to a phone's home screen (V-22). The manifest is added by the signed-in shell only, so
 * the public pages (registration, homework, the parent portal, certificates) never offer to install. No service worker
 * caches anything: without a network there is no student data to show.
 *
 * The address is taken from the icon link of `index.html`, which the build has already put under the base path.
 */
export function useInstallManifest(): void {
  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>(
      'link[rel="icon"][type="image/svg+xml"]',
    );
    if (!icon) return;
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = new URL('pwa-manifest.json', icon.href).href;
    document.head.append(manifest);
    return () => manifest.remove();
  }, []);
}
