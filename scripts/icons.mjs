// Redraws the PNG icons from icon.svg. Run by hand after changing the SVG; the results are committed.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../src/public/icons/', import.meta.url));
const svg = await readFile(dir + 'icon.svg', 'utf8');
const browser = await chromium.launch();
for (const [name, size, scale, square] of [
  ['icon-192', 192, 1, false],
  ['icon-512', 512, 1, false],
  ['maskable-512', 512, 0.8, true],
  ['apple-touch-icon', 180, 0.9, true],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<style>body{margin:0;height:100vh;display:grid;place-items:center;background:${square ? '#1c68b8' : 'transparent'}}svg{width:${scale * 100}vw;height:${scale * 100}vw}</style>${svg}`,
  );
  await page.screenshot({ path: `${dir}${name}.png`, omitBackground: !square });
}
await browser.close();
