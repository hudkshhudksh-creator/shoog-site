'use strict';
const materials=[
  {id:'constitution',title:'Монгол Улсын Үндсэн хууль',source:'Legalinfo.mn',year:1992,language:'Монгол',shelf:'law',category:'Хууль, эрх зүй',tone:'blue',keywords:'иргэн төр үндсэн хууль',href:'https://legalinfo.mn/mn/detail?lawId=367',description:'Монгол Улсын Үндсэн хуулийн эхийг эрх зүйн мэдээллийн нэгдсэн системээс уншина.'},
  {id:'stress',title:'Стресстэй үед хэрэг болох ур чадвар',source:'Дэлхийн эрүүл мэндийн байгууллага',year:2020,language:'Монгол',shelf:'health',category:'Эрүүл мэнд',tone:'teal',keywords:'стресс сэтгэл зүй ДЭМБ WHO гарын авлага',href:'https://www.who.int/publications/i/item/9789240003927',description:'Стресстэй үед хэрэглэх дадлыг тайлбарласан зурагт гарын авлага. Эх сурвалжийн хэлний жагсаалтаас Mongolian-ийг сонгоно.'},
  {id:'rights',title:'Universal Declaration of Human Rights',source:'Нэгдсэн Үндэстний Байгууллага',year:1948,language:'Англи',shelf:'law',category:'Хууль, эрх зүй',tone:'plum',keywords:'хүний эрх түгээмэл тунхаглал UN',href:'https://europe.ohchr.org/universal-declaration-human-rights',description:'Хүний эрхийн түгээмэл тунхаглалын талаарх НҮБ-ын албан ёсны эх сурвалж. Англи хэлээр нээгдэнэ.'}
];
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const query=$('#material-search'),order=$('#sort'),dialog=$('#material-dialog'),container=$('#materials');
const type=$('#type-filter');const featuredBook=materials[0];const originalLinks=[...materials];let saved=new Set();
try{const ids=JSON.parse(localStorage.getItem('shoog-library-saved')||'[]');if(Array.isArray(ids))saved=new Set(ids.filter(id=>typeof id==='string'));}catch{}
let openBook=null, opener=null;
const unicode=s=>String(s).normalize('NFC').toLocaleLowerCase('mn').trim();
const el=(tag,value,className)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(className)e.className=className;return e};
const button=(title,className)=>{const b=el('button',title,className);b.type='button';return b;};
function glyph(kind){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',kind==='bookmark'?'M6 4h12v16l-6-4-6 4z':'M5 4h13v15H7a2 2 0 0 1-2-2V4zm0 13h13M8.5 8h6M8.5 11h5');
 svg.append(p);return svg;
}
function changeSave(id){
 if(saved.has(id))saved.delete(id);else saved.add(id);
 try{localStorage.setItem('shoog-library-saved',JSON.stringify([...saved]));}catch{}
 render();
 if(openBook)paintDialogSave();
}
function paintDialogSave(){
 const isSaved=saved.has(openBook.id),b=$('#dialog-save');
 b.textContent=isSaved?'★ Дуртай':'☆ Дуртай';b.setAttribute('aria-pressed',String(isSaved));
}
const bookURL=(item,reading=false,page=1)=>{
 const p=new URLSearchParams({book:item.id});
 if(reading){p.set('read','1');if(page>1)p.set('page',String(page));}
 return location.pathname+location.search+'#'+p;
};
let returnHash='';
function updateReaderLink(item,reading,page){
 if(openBook?.id===item.id)history.replaceState(null,'',bookURL(item,reading,page));
}
function putMeta(item){
 const date=Date.parse(item.publishedAt||'');
 const pairs=[['Зохиогч / эх сурвалж',item.source],['Хэвлэсэн он',item.year],['Хуудас',item.pageCount],['Хэмжээ',Number.isFinite(item.size)?item.size<1048576?Math.max(1,Math.round(item.size/1024))+' КБ':new Intl.NumberFormat('mn',{maximumFractionDigits:1}).format(item.size/1048576)+' МБ':null],['Төрөл',item.category],['Хэл',item.language],['Формат',item.pdf?'PDF':'Цахим эх сурвалж'],['Нэмэгдсэн',Number.isFinite(date)?new Date(date).toISOString().slice(0,10):null]];
 $('#dialog-meta').replaceChildren(...pairs.filter(([,v])=>v).map(([k,v])=>{
  const group=el('div');group.append(el('dt',k),el('dd',v));return group;
 }));
}
function resumeOf(item){
 if(!item?.pdf)return null;
 const progress=window.shoogReader?.getProgress(item.id);
 return progress?.page>1?progress:null;
}
function paintResume(item){
 const progress=resumeOf(item);
 $('#record-progress').hidden=!progress;
 $('#record-progress-page').textContent=progress?progress.label+'-р хуудас':'';
 $('#dialog-read-label').textContent=progress?progress.label+'-р хуудаснаас үргэлжлүүлэх':'Унших';
 $('#dialog-first').textContent=progress?'Эхнээс унших':'Эхний хуудас';
}
function openMaterial(item,startButton,fromURL=false){
 if(!dialog.open){
  opener=startButton;
  if(!fromURL)returnHash=location.hash.startsWith('#book=')?'':location.hash;
 }else if(startButton?.dataset.detailId){opener=startButton;}
 openBook=item;
 $('#dialog-category').textContent=item.category;
 $('#dialog-title').textContent=item.title;
 $('#dialog-byline').textContent=item.source||'';
 $('#dialog-byline').hidden=!item.source;
 $('#dialog-description').textContent=item.description||'';
 $('#record-summary').hidden=!item.description;
 $('#dialog-link').href=item.href;
 $('#dialog-download').href=item.href;
 $('#dialog-link').hidden=item.pdf;
 for(const id of ['dialog-read','dialog-download','dialog-first'])$('#'+id).hidden=!item.pdf;
 $('#dialog-copy-status').hidden=true;
 putMeta(item);paintDialogSave();paintResume(item);
 const related=materials.filter(x=>x.id!==item.id&&x.category===item.category).slice(0,8);
 $('#dialog-related').hidden=!related.length;
 $('#related-list').replaceChildren(...related.map(other=>{
  const target=button(other.title,'related-card');target.addEventListener('click',()=>openMaterial(other,null));return target;
 }));
 if(!fromURL)history.pushState(null,'',bookURL(item));
 if(!dialog.open)dialog.showModal();
 $('#record-scroll').scrollTop=0;$('#close-dialog').focus({preventScroll:true});
}
function launchReader(first=false,page=null){
 if(!openBook?.pdf||!window.shoogReader)return;
 const item=openBook;
 window.shoogReader.open(item,{first,page,onPage:(pageNumber,count)=>{
  item.pageCount=count;putMeta(item);updateReaderLink(item,true,pageNumber);
 },onClose:()=>{
  updateReaderLink(item,false,1);
  if(openBook?.id===item.id){paintResume(item);render();}
  if(dialog.open)$('#dialog-read').focus();
 }});
}
function syncBookURL(){
 const params=new URLSearchParams(location.hash.slice(1)),id=params.get('book');
 if(!id){
  window.shoogReader?.close(true);
  if(dialog.open){skipLocation=true;dialog.close();}
  return;
 }
 const item=materials.find(b=>b.id===id);if(!item)return;
 if(openBook?.id!==id){window.shoogReader?.close(true);openMaterial(item,null,true);}
 if(params.get('read')==='1'&&item.pdf&&!$('#pdf-reader').open)launchReader(false,Number(params.get('page'))||null);
 else if(params.get('read')!=='1')window.shoogReader?.close(true);
}
let skipLocation=false;
function card(item){
 const li=el('li',undefined,'entry'),detail=button(undefined,'entry-open');
 const cover=el('span',undefined,'entry-cover');
 const format=item.pdf?'PDF ном':'Цахим эх сурвалж';
 cover.dataset.tone=item.pdf?['blue','teal','plum','amber'][[...item.id].reduce((n,c)=>n+c.charCodeAt(0),0)%4]:item.tone;
 cover.dataset.titleLength=item.title.length>84?'long':item.title.length>37?'medium':'short';
 cover.setAttribute('aria-hidden','true');
 cover.append(el('strong',item.title,'cover-title'));
 const progress=resumeOf(item);
 const body=el('div',undefined,'entry-body'),heading=el('h3');heading.append(detail);
 detail.dataset.detailId=item.id;
 detail.setAttribute('aria-label',item.title+' · '+(item.pdf?'Дэлгэрэнгүй':'Танилцах'));
 detail.append(el('span',item.title));
 detail.addEventListener('click',()=>openMaterial(item,detail));
 body.append(heading,el('p',[format,item.year,item.language].filter(Boolean).join(' · '),'entry-meta'));
 const footer=el('div',undefined,'entry-actions');
 if(item.pdf){
  const read=button(progress?progress.label+'-р хуудаснаас үргэлжлүүлэх':'Унших','entry-read');
  read.setAttribute('aria-label',item.title+' · '+read.textContent);
  read.addEventListener('click',()=>{openMaterial(item,read);launchReader(false,progress?.page);});
  footer.append(read);
 }else footer.append(el('span',item.source,'entry-source'));
 const bookmark=button(undefined,'bookmark');bookmark.dataset.saveId=item.id;
 const on=saved.has(item.id);
 bookmark.setAttribute('aria-pressed',String(on));bookmark.setAttribute('aria-label',item.title+(on?' · Хадгалснаас хасах':' · Хадгалах'));bookmark.title=on?'Хадгалснаас хасах':'Хадгалах';
 bookmark.append(glyph('bookmark'));
 bookmark.addEventListener('click',()=>{changeSave(item.id);(container.querySelector('[data-save-id="'+item.id+'"]')||type).focus();});
 footer.append(bookmark);li.append(cover,body,footer);return li;
}
function render(){
 const terms=unicode(query.value).split(/\s+/).filter(Boolean);
 const filtered=materials.filter(m=>{
  if(type.value&&m.category!==type.value)return false;
  const h=unicode([m.title,m.category,m.source,m.language,m.keywords,m.year].join(' '));return terms.every(t=>h.includes(t));
 });
 if(order.value==='new')filtered.sort((a,b)=>b.year-a.year);
 if(order.value==='old')filtered.sort((a,b)=>a.year-b.year);
 if(order.value==='name')filtered.sort((a,b)=>a.title.localeCompare(b.title,'mn'));
 $('#material-count').textContent=filtered.length+' материал';
 $('#reset-search').hidden=!query.value;$('#no-result').hidden=filtered.length>0;
 $('#empty-copy').textContent='Өөр түлхүүр үгээр хайх эсвэл төрлөө солино уу.';
 container.replaceChildren(...filtered.map(card));
}
query.addEventListener('input',render);order.addEventListener('change',render);type.addEventListener('change',render);
$('#reset-search').addEventListener('click',()=>{query.value='';render();query.focus();});
$('#clear-all').addEventListener('click',()=>{query.value='';type.value='';order.value='featured';render();query.focus();});
$('#feature-open').addEventListener('click',e=>openMaterial(featuredBook,e.currentTarget));
$('#close-dialog').addEventListener('click',()=>dialog.close());
$('#dialog-save').addEventListener('click',()=>{if(openBook)changeSave(openBook.id);});
$('#dialog-read').addEventListener('click',()=>launchReader(false,resumeOf(openBook)?.page));
$('#dialog-first').addEventListener('click',()=>launchReader(true));
$('#dialog-copy').addEventListener('click',async()=>{
 if(!openBook)return;
 const url=new URL(bookURL(openBook),location.origin).href,status=$('#dialog-copy-status');
 try{await navigator.clipboard.writeText(url);status.textContent='Номын холбоосыг хууллаа.';}catch{status.textContent=url;}
 status.hidden=false;
});
addEventListener('hashchange',syncBookURL);
addEventListener('DOMContentLoaded',syncBookURL);
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}});
dialog.addEventListener('close',()=>{const id=openBook?.id;
  const target=opener?.isConnected?opener:container.querySelector('[data-detail-id="'+id+'"]')||type;
  if(!skipLocation)history.replaceState(null,'',location.pathname+location.search+returnHash);
  skipLocation=false;target?.focus();openBook=null;opener=null;
});
let managedTypes=[];
function refreshTypes(){
 const selected=type.value;
 const names=[...new Set([...managedTypes,...materials.map(b=>b.category)])].sort((a,b)=>a.localeCompare(b,'mn'));
 type.replaceChildren(new Option('Бүх төрөл',''),...names.map(name=>new Option(name,name)));
 type.value=names.includes(selected)?selected:'';
}
refreshTypes();render();
fetch('/api/library/books').then(async response=>{
 if(!response.ok)throw new Error('unavailable');
 const payload=await response.json();
 const toKey=name=>String(name).normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('mn');
 const suppressed=new Set(payload.inactive||[]);
 managedTypes=(payload.categories||[]).filter(name=>typeof name==='string');
 for(const item of originalLinks){
  const key=toKey(item.category);
  if(suppressed.has(key))item.category='Ангилаагүй';
  else item.category=managedTypes.find(name=>toKey(name)===key)||item.category;
 }
 const items=payload.books.filter(x=>typeof x.id==='string'&&/^[a-f0-9-]{36}$/.test(x.id)&&typeof x.title==='string'&&typeof x.category==='string');
 materials.unshift(...items.map(book=>({...book,pdf:true,tone:'blue',href:'/library-files/'+book.id+'.pdf'})));
 refreshTypes();render();syncBookURL();
}).catch(()=>{
 const notice=$('#library-notice');notice.textContent='Шинээр нэмсэн PDF номуудыг одоогоор ачаалж чадсангүй. Хуудсыг шинэчлээд үзээрэй.';notice.hidden=false;
});
