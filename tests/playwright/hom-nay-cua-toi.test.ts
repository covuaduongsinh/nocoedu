/// <reference lib="dom" />
import { expect, test } from '@playwright/test';
import path from 'node:path';

/**
 * "Hôm nay của tôi" in a real browser (`tests/fixtures/hom-nay-cua-toi.tsx`): a class of 12 on a phone, in both themes,
 * does not scroll sideways, the buttons are big enough to tap and "save" stays at the bottom of the screen.
 *
 * Like the other fixtures, it needs the application's Vite: start `pnpm dev`, set `APP_URL` to the `Local:` address it
 * prints and run `pnpm exec playwright test tests/playwright/hom-nay-cua-toi.test.ts`.
 * `HOM_NAY_EVIDENCE_DIR` keeps screenshots.
 */
const applicationUrl = process.env.APP_URL;
test.skip(!applicationUrl, 'Set APP_URL to the running application entry.');
const fixture = `${applicationUrl?.replace(/\/$/, '')}/tests/fixtures/hom-nay-cua-toi.html`;

for (const dark of [false, true]) {
  for (const width of [412, 390, 375]) {
    test(`takes the register of 12 students on a phone ${width}px wide in the ${dark ? 'dark' : 'light'} theme`, async ({
      page,
    }) => {
      const height = 844;
      await page.setViewportSize({ width, height });
      await page.goto(`${fixture}${dark ? '?dark' : ''}`);
      const save = page.getByRole('button', { name: 'Lưu buổi' });
      await expect(save).toBeVisible();
      const cards = page.locator('li[aria-label^="Học viên Mẫu"]');
      await expect(cards).toHaveCount(12);
      const fits = () =>
        page.evaluate(() => {
          const root = document.documentElement;
          return root.scrollWidth <= root.clientWidth;
        });
      expect(await fits()).toBe(true);

      const buttons = cards.first().getByRole('group').getByRole('button');
      await expect(buttons).toHaveCount(6);
      for (const button of await buttons.all()) {
        const box = (await button.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(43.5);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }

      // "Save" is on screen before any scrolling and in the middle of the list.
      const onScreen = async () => {
        const box = (await save.boundingBox())!;
        return box.y >= 0 && box.y + box.height <= height + 1;
      };
      expect(await onScreen()).toBe(true);
      await cards.nth(6).scrollIntoViewIfNeeded();
      expect(await onScreen()).toBe(true);
      if (process.env.HOM_NAY_EVIDENCE_DIR)
        await page.screenshot({
          path: path.join(
            process.env.HOM_NAY_EVIDENCE_DIR,
            `hom-nay-${width}-${dark ? 'dark' : 'light'}.png`,
          ),
        });

      // One absence and one comment, then one tap to save the whole lesson.
      await cards.nth(3).getByRole('button', { name: 'Vắng có phép' }).click();
      await cards.nth(4).getByRole('button', { name: 'Thêm nhận xét' }).click();
      await cards.nth(4).getByRole('textbox').fill('Tập trung tốt');
      expect(await fits()).toBe(true);
      await save.click();
      await expect(page.getByText('Đã lưu buổi')).toBeVisible();
      const sent = await page.evaluate(() =>
        (
          window as unknown as { fixtureCalls: { path: string }[] }
        ).fixtureCalls.filter((call) => call.path === 'buoiHoc/luuTron'),
      );
      expect(sent).toHaveLength(1);
    });
  }
}
