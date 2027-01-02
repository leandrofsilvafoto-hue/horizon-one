// Draws public/logo-*.png from icon.svg. Run again after changing the icon: node tools/icons.mjs
// Use a new file name for a new drawing, here, in index.html and in the manifest, because browsers keep showing the picture they stored under the old one.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const svg = readFileSync(new URL('./icon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch({ channel: 'chrome' });
for (const size of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: new URL(`../public/logo-${size}.png`, import.meta.url).pathname });
}
await browser.close();
