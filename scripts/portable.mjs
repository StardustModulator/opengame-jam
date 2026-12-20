import {readFileSync,writeFileSync} from 'node:fs';
const home = new URL('../dist/', import.meta.url);
const page = readFileSync(new URL('index.html',home),'utf8');
const script=/<script type="module" crossorigin src="(\.\/assets\/index-[\w-]+\.js)"><\/script>/;
const match=page.match(script);
if(!match)throw Error('Unknown bundle layout');
const code=readFileSync(new URL(match[1],home),'utf8');
if(/<\/script/i.test(code))throw Error('Unsafe inline script boundary');
const font=readFileSync(new URL('fonts/Dune_Rise.woff2',home)).toString('base64');
const notice=readFileSync(new URL('fonts/License.txt',home),'utf8');
if(!page.includes('fonts/Dune_Rise.woff2') || notice.includes('-->'))throw Error('Check font packaging');
const file=page.replace('fonts/Dune_Rise.woff2',`data:font/woff2;base64,${font}`)
  .replace(script,()=>`<script type="module">${code}</script>\n<!--${notice}-->`);
if(/<(script|link)[^>]+(src|href)="(?!data:)/i.test(file))throw Error('External resource remains');
writeFileSync(process.argv[2]||'TEACH-MODE-Blackout.html',file);
