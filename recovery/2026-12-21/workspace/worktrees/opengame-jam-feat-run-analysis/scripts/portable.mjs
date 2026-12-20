// Packs dist/ into one offline HTML file: node scripts/portable.mjs <output.html>
// The script, fonts, artwork and credits become part of the file; licence notices go into comments.
import {readFileSync,writeFileSync} from 'node:fs';
const home = new URL('../dist/', import.meta.url);
const bytes = p => readFileSync(new URL(p,home));
let page = bytes('index.html').toString('utf8');
const script=/<script type="module" crossorigin src="(\.\/assets\/index-[\w-]+\.js)"><\/script>/;
const match=page.match(script);
if(!match)throw Error('Unknown bundle layout');
const code=bytes(match[1]).toString('utf8');
if(/<\/script/i.test(code))throw Error('Unsafe inline script boundary');

const types={woff2:'font/woff2',png:'image/png',svg:'image/svg+xml',txt:'text/plain;charset=utf-8'};
const packed=new Set();
// Only URL positions: url(...), src="..." and href="...". Vite may write them with or without the leading ./
page=page.replace(/(url\(["']?|(?:src|href)=["'])(?:\.?\/)?((?:fonts|instruments)\/[\w.-]+\.(\w+))/g,(_,before,path,ext)=>{
  if(!types[ext])throw Error(`Unknown asset type: ${path}`);
  packed.add(path);
  return `${before}data:${types[ext]};base64,${bytes(path).toString('base64')}`;
});
for(const path of ['fonts/Dune_Rise.woff2','fonts/Roboto-Regular.woff2','fonts/Roboto-Bold.woff2','instruments/CREDITS.txt','instruments/mission-data-symbol.png',
  ...['play','pause','rotate-ccw','step-forward','route'].map(n=>`instruments/${n}.svg`)])
  if(!packed.has(path))throw Error(`Not embedded: ${path}`);
// Browsers will not open a data: page in a tab, so the credits link saves the file instead.
page=page.replace('<a id="credits"','<a id="credits" download="TEACH-MODE-credits.txt"');
if(!page.includes('<a id="credits" download='))throw Error('Credits link not found');
if(/(?:src|href)=["']?(?!["']?data:)[^\s>]/i.test(page.replace(script,''))||/url\((?!["']?data:)/i.test(page))throw Error('External resource remains');

const notices=['fonts/License.txt','fonts/Roboto-LICENSE.txt','instruments/CREDITS.txt'].map(path=>{
  const text=bytes(path).toString('utf8');
  if(/--!?>/.test(text))throw Error(`Unsafe notice: ${path}`);
  return `<!-- ${path}\n${text}-->`;
});
writeFileSync(process.argv[2]||'TEACH-MODE-Blackout.html',page.replace(script,()=>`<script type="module">${code}</script>\n${notices.join('\n')}`));
