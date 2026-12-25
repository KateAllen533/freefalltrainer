// Builds dist/ (the website) and release/freefall-trainer.html (one file that opens with no server).
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
await rm('dist', { recursive: true, force: true });
await rm('release', { recursive: true, force: true });
await mkdir('dist/fonts', { recursive: true });
await mkdir('release');

await cp('src/public', 'dist', { recursive: true });
for (const [family, weights] of [
  ['barlow', [400, 500, 600, 700]],
  ['barlow-semi-condensed', [600, 700]],
]) {
  for (const weight of weights) {
    const file = `${family}-latin-${weight}-normal.woff2`;
    await cp(`node_modules/@fontsource/${family}/files/${file}`, `dist/fonts/${file}`);
  }
  await cp(`node_modules/@fontsource/${family}/LICENSE`, `dist/fonts/${family}-LICENSE.txt`);
}

await build({
  entryPoints: ['src/js/main.js'],
  outfile: 'dist/app.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
});
await build({ entryPoints: ['src/styles.css'], outfile: 'dist/styles.css', minify: true });
const html = await readFile('src/index.html', 'utf8');
await writeFile('dist/index.html', html);
await writeFile('dist/.nojekyll', '');

// Service worker: two caches, each named after a hash of what is in it.
const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && f.name !== '.nojekyll' && !f.name.endsWith('LICENSE.txt'))
  .map((f) => join(f.parentPath, f.name).replaceAll('\\', '/').replace('dist/', ''))
  .sort();
const named = async (label, group) => {
  const hash = createHash('sha256');
  for (const file of group) hash.update(file).update(await readFile(`dist/${file}`));
  return `freefall-${label}-${hash.digest('hex').slice(0, 12)}`;
};
const isGround = (f) => f.startsWith('ground/');
const app = files.filter((f) => !isGround(f));
const cacheList = {
  [await named('app', app)]: ['./', ...app.filter((f) => f !== 'index.html')],
  [await named('ground', files.filter(isGround))]: files.filter(isGround),
};
const worker = await readFile('src/sw.js', 'utf8');
await writeFile('dist/sw.js', worker.replace('__CACHES__', JSON.stringify(cacheList)));

// Single file: fonts, styles and script inlined. Function replacers keep "$" in the code literal.
let css = await readFile('dist/styles.css', 'utf8');
for (const [match, file] of [...css.matchAll(/url\(["']?(fonts\/[^"')]+)["']?\)/g)]) {
  const data = (await readFile(`dist/${file}`)).toString('base64');
  css = css.replace(match, () => `url(data:font/woff2;base64,${data})`);
}
const js = (await readFile('dist/app.js', 'utf8')).replaceAll('</script', '<\\/script');
const ground = {};
for (const file of await readdir('dist/ground')) {
  const type = file.endsWith('.json') ? 'application/json' : 'image/webp';
  ground[file] = `data:${type};base64,${(await readFile(`dist/ground/${file}`)).toString('base64')}`;
}
const swap = (text, pattern, value) => {
  if (!pattern.test(text)) throw new Error(`Single file: nothing matches ${pattern}`);
  return text.replace(pattern, () => value);
};
let single = html.replace(/\s*<link\s[^>]*rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '');
single = swap(single, /\s*<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, '');
single = swap(single, /<link\s[^>]*href="styles\.css"[^>]*>/, `<style>${css}</style>`);
single = swap(
  single,
  /<script src="app\.js" defer><\/script>/,
  `<script>globalThis.FREEFALL_GROUND=${JSON.stringify(ground)}</script><script>${js}</script>`,
);
await writeFile('release/freefall-trainer.html', single);
console.log(
  `Built ${files.length} files and the single-file copy (${(single.length / 1048576).toFixed(1)} MB)`,
);
