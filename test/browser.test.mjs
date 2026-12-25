import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from '../scripts/serve.mjs';

let browser, site;
before(async () => {
  site = await serve();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  site?.close();
});

// Runs the app's clock faster than real time and records what it says and shows.
function fastClock() {
  window.said = [];
  window.cues = [];
  speechSynthesis.speak = (u) => said.push(u.text);
  let now = performance.now();
  performance.now = () => now;
  const frame = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => frame(() => f((now += 200)));
  addEventListener('DOMContentLoaded', () => {
    const cue = document.querySelector('#cue');
    new MutationObserver(() => cue.textContent && cues.push(cue.textContent)).observe(cue, {
      childList: true,
    });
  });
}

// Most tests use the simple view: they check behaviour, and it runs much faster.
async function open(
  address,
  { width = 390, height = 780, view = 'simple', from = browser, ...options } = {},
) {
  const url = `${address}?view=${view}`;
  const context = await from.newContext({ viewport: { width, height }, ...options });
  const page = await context.newPage();
  const problems = [];
  const outside = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('request', (r) => {
    if (!r.url().startsWith(new URL(url).origin) && !/^(data|file|blob):/.test(r.url()))
      outside.push(r.url());
  });
  await page.addInitScript(fastClock);
  await page.goto(url);
  return { context, page, problems, outside };
}

const landed = (page) => page.waitForSelector('#debrief:not([hidden])', { timeout: 300_000 });

async function handsFreeJump(page) {
  await page.click('#exit');
  await landed(page);
  const said = await page.evaluate(() => window.said);
  assert.deepEqual(said, [
    'Lock on',
    'Wave off. Pull!',
    'Check canopy. There, square, steerable',
    'Flare',
    'Turn right',
    'Turn left',
    'Fly to the holding area',
    'Decision altitude. Is it safe to land?',
    'Two thousand. Pick your landing area',
    'Nine hundred. Downwind',
    'Six hundred. Turn base',
    'Three hundred. Final',
    'Flare!',
  ]);
  assert.ok((await page.evaluate(() => window.cues)).includes('5,500 ft. Wave off. Pull!'));
  assert.match(await page.innerText('#verdict'), /^Soft landing/);
}

test('one tap runs a full hands-free jump to a soft landing', async () => {
  const { context, page, problems, outside } = await open(site.url);
  await handsFreeJump(page);
  assert.deepEqual(problems, []);
  assert.deepEqual(outside, [], 'the page should load nothing from other sites');
  await context.close();
});

test('riding up from the runway leads straight into the jump', async () => {
  const { context, page, problems } = await open(site.url);
  await page.click('#ride');
  await page.waitForFunction(() => window.said.includes('Wave off. Pull!'), null, { timeout: 300_000 });
  const said = await page.evaluate(() => window.said);
  assert.deepEqual(said.slice(0, said.indexOf('Lock on')), [
    'Takeoff',
    'Climbing, sped up',
    'Passing 5,000 ft. Check your altimeter.',
    'Passing ten thousand. Gear check',
    'Door',
    'Check the spot',
    'Ready',
    'Set',
    'Arch!',
  ]);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the realistic view loads every photo and draws the plane and ground', async (t) => {
  const { context, page, problems, outside } = await open(site.url, {
    view: 'real',
    width: 400,
    height: 600,
  });
  await page.waitForFunction(
    () =>
      document.querySelector('#stage').classList.contains('real') &&
      document.querySelector('#loading').hidden,
    null,
    { timeout: 300_000 },
  );
  const blank = await context.newPage();
  await page.bringToFront();
  // Colours in a thin band should vary: a blank or failed scene is one flat colour.
  const spread = async () => {
    const shot = await page.locator('#stage').screenshot({ type: 'png' });
    // Decoded on a blank page, because the app's own security policy blocks data: addresses.
    return blank.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const pen = canvas.getContext('2d');
      pen.drawImage(image, 0, 0);
      const { data: px } = pen.getImageData(0, 130, image.width, 60);
      const seen = new Set();
      for (let i = 0; i < px.length; i += 4)
        seen.add((px[i] >> 3) * 1024 + (px[i + 1] >> 3) * 32 + (px[i + 2] >> 3));
      return seen.size;
    }, shot.toString('base64'));
  };
  assert.ok((await spread()) > 40, 'the view from the door should have detail in it');
  await page.click('#exit');
  await page.waitForFunction(() => window.said.includes('Lock on'), null, { timeout: 300_000 });
  assert.deepEqual(problems, []);
  assert.deepEqual(outside, []);
  await context.close();
});

test('a scored jump records the pull and a toggle press takes over', async () => {
  const { context, page, problems } = await open(site.url);
  await page.check('[value=glance]', { force: true });
  await page.click('#exit');
  await page.waitForTimeout(300);
  await page.keyboard.press('w');
  await page.keyboard.press('p');
  await page.waitForSelector('#fly:not([hidden])');
  await page.keyboard.press('ArrowRight', { delay: 100 });
  assert.match(await page.innerText('#maptxt'), /You have the toggles/);
  await landed(page);
  assert.match(await page.innerText('#debrief'), /early/);
  assert.equal(await page.locator('#log tbody tr').count(), 1);
  await page.reload();
  assert.equal(await page.locator('#log tbody tr').count(), 1, 'the jump list survives a reload');
  assert.deepEqual(problems, []);
  await context.close();
});

test('it still opens and runs with no connection', async () => {
  const { context, page } = await open(site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  assert.ok(await page.evaluate(() => document.fonts.load('600 16px Barlow').then((f) => f.length > 0)));
  await page.click('#conly');
  await landed(page);
  await context.close();
});

test('the single-file copy works straight from disk', async () => {
  const file = new URL('../release/freefall-trainer.html', import.meta.url);
  const { context, page, problems, outside } = await open('file://' + fileURLToPath(file));
  await handsFreeJump(page);
  assert.deepEqual(problems, []);
  assert.deepEqual(outside, []);
  await context.close();
});

for (const width of [360, 700, 1200])
  test(`nothing runs off the side at ${width} px`, async () => {
    const { context, page } = await open(site.url, { width });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      0,
    );
    await context.close();
  });
