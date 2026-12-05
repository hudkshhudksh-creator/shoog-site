import {readFile, readdir, mkdir, rm, writeFile, copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',png:'image/png',webp:'image/webp',wasm:'application/wasm',txt:'text/plain; charset=utf-8',ttf:'font/ttf',pfb:'application/octet-stream',bcmap:'application/octet-stream'};
const assets=Object.create(null);
async function include(relative=''){
 for(const item of (await readdir('public/'+relative,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
  const key=relative+item.name;
  if(item.isDirectory()){await include(key+'/');continue;}
  const type=types[item.name.split('.').at(-1)];
  if(!type||!item.isFile())throw Error('Unsupported asset: '+key);
  const raw=await readFile('public/'+key);
  const compact=key.startsWith('pdfjs/')?gzipSync(raw,{level:9}):raw;
  const zipped=compact.length+16<raw.length;
  assets[key]=[type,(zipped?compact:raw).toString('base64'),zipped];

 }
}
await include();
const source=await readFile('worker/index.mjs','utf8');
const admin=await readFile('worker/admin.mjs','utf8');
const management=await readFile('worker/books.mjs','utf8');
await rm('dist',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await writeFile('dist/server/index.js','const ASSETS='+JSON.stringify(assets)+';\n'+source+'\n'+admin+'\n'+management);
