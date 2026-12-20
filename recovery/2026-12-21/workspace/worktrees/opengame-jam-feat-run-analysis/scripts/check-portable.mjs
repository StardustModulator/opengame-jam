// Checks a file made by scripts/portable.mjs: fonts, artwork and notices are embedded byte for byte, nothing is left outside.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const target = process.argv[2];
if (!target) { console.error('Usage: node scripts/check-portable.mjs <portable.html>'); process.exit(2); }
const file = readFileSync(target, 'utf8'), source = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url));
const art = ['play', 'pause', 'rotate-ccw', 'step-forward', 'route'].map((n) => `instruments/${n}.svg`);
for (const p of ['fonts/Dune_Rise.woff2', 'fonts/Roboto-Regular.woff2', 'fonts/Roboto-Bold.woff2', 'instruments/mission-data-symbol.png', 'instruments/CREDITS.txt', ...art])
  assert(file.includes(`;base64,${source(p).toString('base64')}`), `${p} is not embedded`);
for (const p of ['fonts/License.txt', 'fonts/Roboto-LICENSE.txt', 'instruments/CREDITS.txt'])
  assert(file.includes(source(p).toString('utf8')), `the notice ${p} is missing`);
const shell = file.replace(/<script type="module">[\s\S]*?<\/script>/, '').replace(/<!--[\s\S]*?-->/g, '');
assert(!/(?:src|href)=["']?(?!["']?data:)[^\s>]/i.test(shell), 'a src or href points outside the file');
assert(!/url\((?!["']?data:)/i.test(shell), 'a CSS url() points outside the file');
console.log('portable: 3 fonts, 6 artworks, credits and 3 notices embedded, no outside references');
