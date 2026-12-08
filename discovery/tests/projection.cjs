const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const [width, entry] of [[390, 'index.html#welcome'], [1366, 'library.html#topics']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      const [file, hash] = entry.split('#');
      await page.goto(pathToFileURL(path.resolve('discovery', file)).href + '#' + hash);
      const popup = page.waitForEvent('popup');
      await page.getByRole('link', { name: '投屏', exact: true }).click();
      const screen = await popup;
      const content = screen.frameLocator('iframe');
      await content.locator('.site-header').waitFor();
      assert.ok(screen.frame({ name: 'atlasProjection' }).url().endsWith(entry));
      assert.equal(await content.getByRole('link', { name: '投屏', exact: true }).count(), 0);
      for (const mode of ['x', 'y', 'normal']) {
        await screen.locator('#mode').selectOption(mode);
        const box = await screen.locator('main').boundingBox();
        const frame = await screen.locator('iframe').boundingBox();
        const viewport = await content.locator('html').evaluate(() => [innerWidth, innerHeight]);
        assert.ok(Math.abs(frame.width - box.width) < 1 && Math.abs(frame.height - box.height) < 1);
        assert.ok(Math.abs(frame.width / viewport[0] - (mode === 'x' ? 0.64 : 1)) < 0.002);
        assert.ok(Math.abs(frame.height / viewport[1] - (mode === 'y' ? 0.64 : 1)) < 0.002);
      }
      await screen.locator('#mode').selectOption('x');
      await screen.locator('#amount').fill('75');
      const bodyWidth = await content.locator('html').evaluate(() => innerWidth);
      assert.ok(Math.abs(width / bodyWidth - 0.75) < 0.002);
      const target = await content.getByRole('button', { name: '切换配色' }).evaluate(button => {
        const rect = button.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      });
      const projected = await screen.locator('iframe').boundingBox();
      await screen.mouse.click(projected.x + target.x * projected.width / bodyWidth, projected.y + target.y);
      assert.ok(await content.locator('#palette-panel').isVisible());
      await screen.locator('#mode').selectOption('y');
      await screen.locator('#amount').fill('80');
      const bodyHeight = await content.locator('html').evaluate(() => innerHeight);
      assert.ok(Math.abs(projected.height / bodyHeight - 0.8) < 0.002);
      await screen.close();
      await page.close();
      console.log(width, entry, 'passed');
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
