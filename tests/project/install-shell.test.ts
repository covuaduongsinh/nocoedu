import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const file = (path: string) =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));
const html = readFileSync(file('index.html'), 'utf8');
const manifest = JSON.parse(
  readFileSync(file('public/assets/pwa-manifest.json'), 'utf8'),
) as {
  lang: string;
  start_url: string;
  scope: string;
  icons: { src: string; sizes: string }[];
};

describe('the page shell of the club (V-22)', () => {
  it('says it is Vietnamese and carries the name of the club', () => {
    expect(html).toContain('<html lang="vi">');
    expect(html).toContain('<title>NocoEdu - Cờ vua Dương Sinh</title>');
    expect(html).not.toContain('NocoBase administration console');
  });

  it('leaves the manifest to the signed-in shell, never to a public page', () => {
    expect(html).not.toMatch(/rel="manifest"/u);
  });

  it('opens the coach screen from the home screen, with icons that exist', () => {
    // Resolved against the manifest, which sits in `assets/` under the base path.
    const base = 'https://example.test/main/assets/pwa-manifest.json';
    expect(new URL(manifest.start_url, base).pathname).toBe('/main/hom-nay');
    expect(new URL(manifest.scope, base).pathname).toBe('/main/');
    expect(manifest.icons.map((icon) => icon.sizes)).toContain('192x192');
    expect(manifest.icons.map((icon) => icon.sizes)).toContain('512x512');
    for (const icon of manifest.icons)
      expect(existsSync(file(`public/assets/${icon.src}`))).toBe(true);
    expect(existsSync(file('public/assets/apple-touch-icon.png'))).toBe(true);
  });
});
