'use strict';
(()=>{
 const $=s=>document.querySelector(s),dialog=$('#pdf-reader'),shell=$('#reader-shell'),full=$('#reader-full'),view=$('#reader-view'),sheet=$('#reader-sheet'),side=$('#reader-side'),status=$('#reader-status'),number=$('#reader-number'),range=$('#reader-range');
 const base='/pdfjs/';
 let modulePromise=null,state=null,mode='',searchVersion=0,sizeObserver=null;
 const markKey=id=>'shoog-pdf-page-mark:'+id,progressKey=id=>'shoog-pdf-progress:'+id, progressLabelKey=id=>'shoog-pdf-progress-label:'+id;
 const save=(key,value)=>{try{value===null?localStorage.removeItem(key):localStorage.setItem(key,String(value));}catch{}};
 const stored=key=>{try{return Number(localStorage.getItem(key))||0;}catch{return 0;}};
 const guard=(s)=>state===s&&dialog.open;
 const ui=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 const button=(text,action)=>{const b=ui('button',text);b.type='button';b.addEventListener('click',action);return b;};
 const normalizeLabel=(value)=>String(value??'').normalize('NFKC').trim().toLocaleLowerCase('mn');
 const offsetKey=s=>'shoog-pdf-numbering:'+s.book.id+':'+(s.doc?.fingerprints?.[0]||s.doc.numPages);
 const displayLabel=(s,page)=>{
  if(s.offset!==null)return page+s.offset>0?String(page+s.offset):'#'+page;
  return s.labels?.[page-1]||String(page);
 };
 const hasLabels=s=>s.offset!==null||Boolean(s.labels);
 function matchPage(s,raw){
  const key=normalizeLabel(raw);
  if(/^#\d+$/.test(key)){
   const page=Number(key.slice(1));return page>=1&&page<=s.doc.numPages?page:null;
  }
  if(s.offset!==null){
   const page=/^\d+$/.test(key)?Number(key)-s.offset:0;
   return page>=1&&page<=s.doc.numPages?page:null;
  }
  if(s.labels){
   const options=s.labelIndex.get(key);
   if(!options?.length)return null;
   return options.length===1?options[0]:'ambiguous';
  }
  const page=/^\d+$/.test(key)?Number(key):0;
  return page>=1&&page<=s.doc.numPages?page:null;
 }
 function markSelected(s,scroll=false){
  const board=s.visual?.element;if(!board)return;
  for(const page of board.querySelectorAll('.book-page[data-page]')){
   const selected=Number(page.dataset.page)===s.page;
   if(selected)page.setAttribute('aria-current','page');else page.removeAttribute('aria-current');
   page.classList.toggle('paper-target',selected&&s.selected);
   if(selected&&scroll&&s.zoom>1)page.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  }
 }
 function jump(s,value,feedback){
  const result=matchPage(s,value);
  if(result==='ambiguous'){feedback.textContent='Энэ дугаар давхарджээ. PDF-ийн дарааллын дугаарыг # тэмдэгтэй бичнэ үү.';return false;}
  if(result===null){feedback.textContent=hasLabels(s)?'Ийм дугаар алга. PDF-ийн дарааллыг # тэмдэгтэй бичиж болно.':'1–'+s.doc.numPages+' хоорондох хуудсын дугаар оруулна уу.';return false;}
  feedback.textContent='';go(result,0,true);return true;
 }
 const limitPage=(s,n)=>Math.min(s.doc?.numPages||1,Math.max(1,Math.round(Number(n)||1)));
 const controls=['#reader-pages','#reader-find','#reader-mark','#reader-fit','#reader-full','#reader-number','#reader-range','#reader-prev','#reader-next','#reader-minus','#reader-plus','#reader-edge-prev','#reader-edge-next','#reader-layout','#reader-submit'];
 function disableTools(){
  const s=state,ready=Boolean(s?.doc);
  for(const selector of controls)$(selector).disabled=!ready;
  if(!ready)return;
  const layout=spread(s);
  $('#reader-prev').disabled=$('#reader-edge-prev').disabled=layout.start<=1;
  $('#reader-next').disabled=$('#reader-edge-next').disabled=layout.start+layout.count>s.doc.numPages;
  $('#reader-layout').disabled=s.doc.numPages<2||view.clientWidth<660;
  $('#reader-layout').setAttribute('aria-pressed',String(layout.count===1));
  $('#reader-layout').setAttribute('aria-label',layout.count===2?'Нэг нүүрээр харах':'Хоёр нүүрээр харах');
  $('#reader-layout').title=layout.count===2?'Нэг нүүрээр харах':'Хоёр нүүрээр харах';
  $('#reader-minus').disabled=s.zoom<=.55;$('#reader-plus').disabled=s.zoom>=2.5;
  $('#reader-mark').setAttribute('aria-pressed',String(stored(markKey(s.book.id))===s.page));
  $('#reader-mark').textContent=stored(markKey(s.book.id))===s.page?'★':'☆';
 }
 function spread(s){
  const count=s.doc?.numPages>1&&!s.single&&view.clientWidth>=660?2:1;
  const start=count===2?Math.floor((s.page-1)/2)*2+1:s.page;
  return {start,count,end:Math.min(start+count-1,s.doc?.numPages||1)};
 }
 function getProgress(id){
  const page=stored(progressKey(id));
  if(!Number.isSafeInteger(page)||page<1)return null;
  try{
   const data=JSON.parse(localStorage.getItem(progressLabelKey(id))||'null');
   if(data?.page===page&&typeof data.label==='string'&&data.label.length<=40)return {page,label:data.label};
  }catch{}
  return {page,label:String(page)};
 }
 function remember(s){
  if(!guard(s)||!s.doc)return;
  save(progressKey(s.book.id),s.page);
  save(progressLabelKey(s.book.id),JSON.stringify({page:s.page,label:displayLabel(s,s.page)}));
  s.options.onPage?.(s.page,s.doc.numPages);
 }
 function sync(s,updateInput=true){
  if(!guard(s)||!s.doc)return;
  range.max=s.doc.numPages;range.value=s.page;
  range.setAttribute('aria-valuetext',displayLabel(s,s.page)+'-р хуудас');
  const pageLabel=displayLabel(s,s.page);
  number.inputMode=s.offset!==null||s.labels?'text':'numeric';
  if(updateInput||document.activeElement!==number||!number.dataset.editing)number.value=pageLabel;
  $('#reader-total').textContent='/ '+s.doc.numPages+(hasLabels(s)?' PDF':'');
  markSelected(s);
  $('#reader-zoom').textContent=Math.round(s.zoom*100)+'%';
  const layout=spread(s);
  const first=displayLabel(s,layout.start),last=displayLabel(s,layout.end);
  $('#reader-spread').textContent=layout.start===layout.end?first+'-р хуудас':first+'–'+last+'-р хуудас';
  disableTools();
 }
 function cancelPaint(s){
  const tasks=s?.renderTasks||[];if(s)s.renderTasks=[];
  for(const task of tasks)task.cancel();
  return Promise.allSettled(tasks.map(task=>task.promise));
 }
 function clonePaper(frame){
  const paper=ui('div');paper.className='turn-copy';
  const source=frame?.querySelector('canvas');
  if(source){
   const copy=ui('canvas');copy.width=source.width;copy.height=source.height;
   copy.style.cssText=source.style.cssText;
   copy.getContext('2d',{alpha:false}).drawImage(source,0,0);
   paper.append(copy);
  }
  return paper;
 }
 function flipLeaf(oldBook,newBook,direction){
  if(!oldBook||oldBook.count!==newBook.count||Math.abs(oldBook.start-newBook.start)!==newBook.count||!direction||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const layer=ui('div');layer.className='page-turn '+(direction>0?'turn-forward':'turn-back');layer.setAttribute('aria-hidden','true');
  const leaf=ui('div');leaf.className='turn-leaf';
  const front=clonePaper(oldBook.frames[direction>0&&newBook.count===2?1:0]);
  const back=clonePaper(newBook.count===2?newBook.frames[direction>0?0:1]:null);
  front.classList.add('turn-front');back.classList.add('turn-backface');
  leaf.append(front,back);
  if(newBook.count===2){
   const still=clonePaper(oldBook.frames[direction>0?0:1]);still.classList.add('turn-still');layer.append(still);
  }
  layer.append(leaf);newBook.element.append(layer);
  leaf.addEventListener('animationend',()=>layer.remove(),{once:true});
  setTimeout(()=>layer.remove(),900);
 }
 async function paint(s,{reset=false,direction=0}={}){
  if(!guard(s)||!s.doc)return;
  const revision=++s.paintVersion,layout=spread(s);
  await cancelPaint(s);
  if(!guard(s)||revision!==s.paintVersion)return;
  if(!s.visual)status.textContent='Хуудас ачаалж байна…';
  try{
   const numbers=Array.from({length:layout.count},(_,i)=>layout.start+i);
   const pages=await Promise.all(numbers.map(n=>n<=s.doc.numPages?s.doc.getPage(n):null));
   if(!guard(s)||revision!==s.paintVersion)return;
   const native=pages.filter(Boolean).map(page=>page.getViewport({scale:1}));
   const widest=Math.max(...native.map(v=>v.width)),tallest=Math.max(...native.map(v=>v.height));
   const expanded=dialog.classList.contains('reader-expanded');
   const margin=view.clientWidth>=660?(expanded?54:140):(expanded?18:32);
   const fit=Math.max(.13,Math.min(expanded?2.15:1.5,(view.clientWidth-margin)/(widest*layout.count),(view.clientHeight-(expanded?17:56))/tallest));
   const scale=fit*s.zoom,cellWidth=Math.max(1,Math.floor(widest*scale)),height=Math.max(1,Math.floor(tallest*scale));
   const book=ui('div');book.className='book-board '+(layout.count===2?'book-spread':'book-single');book.style.setProperty('--paper-w',cellWidth+'px');book.style.setProperty('--paper-h',height+'px');
   const frames=[];
   for(let i=0;i<layout.count;i++){
    const frame=ui('div');frame.className='book-page '+(i?'paper-right':'paper-left');frames.push(frame);book.append(frame);
    const page=pages[i];
    if(!page){frame.classList.add('paper-blank');frame.setAttribute('aria-hidden','true');continue;}
    const viewport=page.getViewport({scale});
    frame.dataset.page=String(numbers[i]);
    const canvas=ui('canvas');canvas.setAttribute('aria-label',displayLabel(s,numbers[i])+'-р хуудас');canvas.setAttribute('role','img');
    const pixels=Math.min(window.devicePixelRatio||1,2,Math.sqrt(7000000/(viewport.width*viewport.height)));
    canvas.width=Math.max(1,Math.floor(viewport.width*pixels));canvas.height=Math.max(1,Math.floor(viewport.height*pixels));
    canvas.style.inlineSize=Math.floor(viewport.width)+'px';canvas.style.blockSize=Math.floor(viewport.height)+'px';
    frame.append(canvas);
    s.renderTasks.push(page.render({canvas,viewport,transform:pixels===1?null:[pixels,0,0,pixels,0,0]}));
   }
   await Promise.all(s.renderTasks.map(task=>task.promise));
   if(!guard(s)||revision!==s.paintVersion)return;
   s.renderTasks=[];
   const bookView={element:book,frames,count:layout.count,start:layout.start};
   const previous=s.visual;s.visual=bookView;sheet.replaceChildren(book);
   flipLeaf(previous,bookView,direction);
   status.textContent='';$('#reader-open-file').hidden=true;
   if(reset)view.scrollTo({top:0,left:0,behavior:'instant'});
   markSelected(s,s.selected);remember(s);
  }catch(error){
   if(!guard(s)||revision!==s.paintVersion||error?.name==='RenderingCancelledException')return;
   await cancelPaint(s);
   status.textContent='Энэ хуудсыг дүрслэх боломжгүй байна.';$('#reader-open-file').hidden=false;
  }
 }
 function go(page,direction=0,highlight=false){
  const s=state;if(!s?.doc)return;
  const before=spread(s);s.page=limitPage(s,page);s.selected=highlight;$('#reader-jump-status').textContent='';sync(s);
  const after=spread(s);
  if(before.start!==after.start||s.visual?.start!==after.start)paint(s,{reset:true,direction});else {markSelected(s,highlight);remember(s);}
 }
 function step(direction){
  const s=state;if(!s?.doc)return;
  const layout=spread(s),page=layout.start+layout.count*direction;
  if(page<1||page>s.doc.numPages)return;
  go(page,direction);
 }
 function zoom(delta){
  const s=state;if(!s?.doc)return;
  s.zoom=delta===0?1:Math.min(2.5,Math.max(.55,Math.round((s.zoom+delta)*100)/100));
  sync(s,false);paint(s);
 }
 function toggleSide(next){
  const s=state;if(!s?.doc)return;
  mode=mode===next?'':next;searchVersion++;
  $('#reader-pages').setAttribute('aria-expanded',String(mode==='pages'));
  $('#reader-find').setAttribute('aria-expanded',String(mode==='find'));
  side.hidden=!mode;side.replaceChildren();
  if(mode==='pages')renderOutline(s);
  if(mode==='find')renderFind(s);
 }
 async function renderOutline(s){
  const list=ui('ul'),form=ui('form'),field=ui('input'),feedback=ui('p');
  field.type='text';field.inputMode=hasLabels(s)?'text':'numeric';field.maxLength=32;field.value=displayLabel(s,s.page);field.setAttribute('aria-label','Очих хуудасны дугаар');
  const submit=ui('button','Хуудас руу очих');submit.type='submit';feedback.setAttribute('role','status');
  form.append(field,submit,feedback);
  form.addEventListener('submit',e=>{e.preventDefault();jump(s,field.value,feedback);});
  side.append(ui('h3','Гарчиг ба хуудсууд'),form);
  const marked=stored(markKey(s.book.id));
  if(marked)side.append(button('★ Хавчуулсан хуудас: '+displayLabel(s,marked),()=>go(marked,0,true)));
  const settings=ui('details'),summary=ui('summary','Хэвлэмэл дугаар тааруулах'),hint=ui('p','Хэрэв номын дугаар PDF-ийн дарааллаас зөрвөл нэг хуудсын PDF дугаар болон цаасан дээрх дугаарыг оруулна уу. Энэ тохиргоо зөвхөн энэ браузерт хадгалагдана.');
  const change=ui('form'),pdf=ui('input'),printed=ui('input'),pdfLabel=ui('label','PDF-ийн дарааллын дугаар'),printLabel=ui('label','Түүн дээр хэвлэсэн дугаар'),apply=ui('button','Тааруулах'),reset=button('Анхны дугаарлалтад буцах',()=>setOffset(s,null));
  pdf.type=printed.type='number';pdf.required=printed.required=true;pdf.min=printed.min='1';pdf.max=String(s.doc.numPages);printed.max='999999';pdf.value=String(s.page);
  if(/^\d+$/.test(displayLabel(s,s.page)))printed.value=displayLabel(s,s.page);
  pdfLabel.append(pdf);printLabel.append(printed);apply.type='submit';change.append(pdfLabel,printLabel,apply,reset);
  change.addEventListener('submit',e=>{
   e.preventDefault();
   const actual=Number(pdf.value),published=Number(printed.value);
   if(Number.isSafeInteger(actual)&&actual>=1&&actual<=s.doc.numPages&&Number.isSafeInteger(published)&&published>=1){s.page=actual;s.selected=true;setOffset(s,published-actual);}
  });
  settings.append(summary,hint,change);side.append(settings,list);
  let outline=null;try{outline=await s.doc.getOutline();}catch{}
  if(!guard(s)||mode!=='pages'||!list.isConnected)return;
  const entries=[];
  function add(branch,depth=0){for(const item of branch||[]){if(entries.length>=120)break;if(item.dest)entries.push({item,depth});if(depth<4)add(item.items,depth+1);}}
  add(outline);
  if(!entries.length){list.append(ui('li','Энэ PDF-д гарчгийн жагсаалт алга.'));return;}
  for(const {item,depth} of entries){
   const li=ui('li');
   const b=button(' '.repeat(depth*2)+(item.title||'Хуудас'),async()=>{
    try{
     const dest=typeof item.dest==='string'?await s.doc.getDestination(item.dest):item.dest;
     if(!Array.isArray(dest)||!guard(s))return;
     const index=Number.isInteger(dest[0])?dest[0]:await s.doc.getPageIndex(dest[0]);if(guard(s))go(index+1,0,true);
    }catch{}
   });
   li.append(b);list.append(li);
  }
 }
 function setOffset(s,value){
  s.offset=value;save(offsetKey(s),value);sync(s);paint(s);
  if(mode==='pages'){side.replaceChildren();renderOutline(s);side.querySelector('summary')?.focus();}
 }
 function renderFind(s){
  const form=ui('form'),field=ui('input'),submit=ui('button','Хайх'),notice=ui('p'),list=ui('ul');
  field.type='search';field.required=true;field.placeholder='Хайх үгээ бичнэ үү';field.setAttribute('aria-label','Номноос хайх үг');submit.type='submit';notice.setAttribute('role','status');
  form.append(field,submit);side.append(ui('h3','Номноос хайх'),form,notice,list);field.focus();
  form.addEventListener('submit',async event=>{
   event.preventDefault();const term=field.value.normalize('NFC').trim().toLocaleLowerCase('mn');if(!term)return;
   const version=++searchVersion;let count=0,hasText=false,last=0;list.replaceChildren();
   try{
    for(let page=1;page<=s.doc.numPages&&count<40;page++){
     if(!guard(s)||version!==searchVersion||mode!=='find')return;
     last=page; if(page===1||page%10===0)notice.textContent='Хайж байна… '+page+' / '+s.doc.numPages;
     const docPage=await s.doc.getPage(page),data=await docPage.getTextContent();
     if(!guard(s)||version!==searchVersion||mode!=='find')return;
     const text=data.items.map(item=>item.str||'').join(' ').normalize('NFC');
     if(text.trim())hasText=true;
     const at=text.toLocaleLowerCase('mn').indexOf(term);
     if(at>=0){count++;const li=ui('li');li.append(button(displayLabel(s,page)+'-р хуудас · '+text.slice(Math.max(0,at-24),at+50),()=>go(page,0,true)));list.append(li);}
    }
    notice.textContent=count?count+' хуудас олдлоо'+(last<s.doc.numPages?' (эхний илэрцүүд).':'.'):hasText?'Илэрц олдсонгүй.':'Энэ PDF зураг хэлбэртэй тул үгээр хайх боломжгүй.';
   }catch{if(guard(s)&&version===searchVersion)notice.textContent='Хайлтыг дуусгаж чадсангүй.';}
  });
 }
 async function open(book,options={}){
  if(dialog.open)return;
  const s={book,options,page:1,zoom:1,single:false,selected:false,labels:null,labelIndex:new Map(),offset:null,doc:null,task:null,renderTasks:[],paintVersion:0,visual:null};state=s;
  mode='';setExpanded(false);side.hidden=true;side.replaceChildren();searchVersion++;
  $('#reader-title').textContent=book.title;$('#reader-byline').textContent=book.source||'';
  $('#reader-download').href=$('#reader-open-file').href=book.href;
  $('#reader-open-file').hidden=true;sheet.replaceChildren();$('#reader-spread').textContent='';
  $('#reader-pages').setAttribute('aria-expanded','false');$('#reader-find').setAttribute('aria-expanded','false');$('#reader-mark').setAttribute('aria-pressed','false');
  status.textContent='Ном нээж байна…';$('#reader-jump-status').textContent='';delete number.dataset.editing;number.value=range.value='1';$('#reader-total').textContent='/ —';$('#reader-zoom').textContent='100%';
  dialog.showModal();view.focus();disableTools();
  try{
   modulePromise??=import(base+'pdf.min.mjs').catch(error=>{modulePromise=null;throw error;});
   const pdf=await modulePromise;if(!guard(s))return;
   pdf.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
   s.task=pdf.getDocument({url:book.href,disableRange:true,isEvalSupported:false,enableXfa:false,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/'});
   s.doc=await s.task.promise;if(!guard(s))return;
   const labels=await s.doc.getPageLabels().catch(()=>null);if(!guard(s))return;
   if(Array.isArray(labels)&&labels.length===s.doc.numPages&&labels.some((label,index)=>label!==String(index+1))){
    s.labels=labels;
    labels.forEach((label,index)=>{
     const key=normalizeLabel(label||String(index+1));const group=s.labelIndex.get(key)||[];
     if(group.length<2)group.push(index+1);
     s.labelIndex.set(key,group);
    });
   }
   try{const raw=localStorage.getItem(offsetKey(s));if(raw!==null&&/^-?\d+$/.test(raw))s.offset=Number(raw);}catch{}
   s.page=limitPage(s,options.first?1:options.page||stored(progressKey(book.id))||1);
   sync(s);paint(s,{reset:true});
   if(typeof ResizeObserver==='function'){
    sizeObserver?.disconnect();let width=view.clientWidth,height=view.clientHeight;
    sizeObserver=new ResizeObserver(()=>{if(guard(s)&&(view.clientWidth!==width||view.clientHeight!==height)){width=view.clientWidth;height=view.clientHeight;sync(s,false);paint(s);}});sizeObserver.observe(view);
   }
  }catch{
   if(guard(s)){status.textContent='PDF-ийг энд нээж чадсангүй. Файлыг тусдаа цонхонд нээх эсвэл татаарай.';$('#reader-open-file').hidden=false;disableTools();}
  }
 }
 function setExpanded(expanded){
  dialog.classList.toggle('reader-expanded',expanded);
  const label=expanded?'Энгийн харагдац руу буцах':'Бүтэн дэлгэцээр томруулах';
  full.setAttribute('aria-label',label);full.setAttribute('aria-pressed',String(expanded));full.title=label;
  full.textContent=expanded?'⤡':'⛶';
  if(state?.doc&&dialog.open)paint(state);
 }
 async function exitExpanded(){
  if(document.fullscreenElement===shell){try{await document.exitFullscreen();}catch{}}
  setExpanded(false);
 }
 async function toggleExpanded(){
  const s=state;if(!s?.doc)return;
  if(dialog.classList.contains('reader-expanded')){await exitExpanded();view.focus({preventScroll:true});return;}
  setExpanded(true);
  if(document.fullscreenEnabled&&typeof shell.requestFullscreen==='function'){
   try{
    await shell.requestFullscreen();
    if(state!==s||!dialog.open||!dialog.classList.contains('reader-expanded')){
     if(document.fullscreenElement===shell)await document.exitFullscreen();
     return;
    }
    s.nativeFull=true;
   }catch{/* The larger reader layout still works without browser fullscreen. */}
  }
  if(state===s&&dialog.open)view.focus({preventScroll:true});
 }
 document.addEventListener('fullscreenchange',()=>{
  if(document.fullscreenElement===shell){if(state&&!state.nativeFull)state.nativeFull=true;return;}
  if(state?.nativeFull){state.nativeFull=false;setExpanded(false);}
 });
 function close(silent=false){
  if(!dialog.open)return;
  dialog.close();const s=state;state=null;sizeObserver?.disconnect();searchVersion++;
  setExpanded(false);
  cancelPaint(s).finally(()=>{s?.task?.destroy()?.catch(()=>{});});
  if(document.fullscreenElement===shell)document.exitFullscreen()?.catch(()=>{});
  if(!silent)s?.options.onClose?.();
 }
 $('#reader-close').addEventListener('click',()=>close());
 dialog.addEventListener('cancel',event=>{
  event.preventDefault();
  if(dialog.classList.contains('reader-expanded')){exitExpanded();return;}
  close();
 });
 for(const id of ['#reader-prev','#reader-edge-prev'])$(id).addEventListener('click',()=>step(-1));
 for(const id of ['#reader-next','#reader-edge-next'])$(id).addEventListener('click',()=>step(1));
 $('#reader-layout').addEventListener('click',()=>{
  if(!state?.doc)return;state.single=!state.single;sync(state,false);paint(state,{reset:true});
 });
 let finger=null;
 view.addEventListener('touchstart',e=>{if(e.touches.length!==1||state?.zoom>1){finger=null;return;}finger=[e.touches[0].clientX,e.touches[0].clientY];},{passive:true});
 view.addEventListener('touchend',e=>{
  if(!finger||!e.changedTouches.length)return;
  const touch=e.changedTouches[0],dx=touch.clientX-finger[0],dy=touch.clientY-finger[1];finger=null;
  if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.6)step(dx<0?1:-1);
 },{passive:true});

 $('#reader-minus').addEventListener('click',()=>zoom(-.2));$('#reader-plus').addEventListener('click',()=>zoom(.2));$('#reader-fit').addEventListener('click',()=>zoom(0));
 $('#reader-pages').addEventListener('click',()=>toggleSide('pages'));$('#reader-find').addEventListener('click',()=>toggleSide('find'));
 $('#reader-mark').addEventListener('click',()=>{
  if(!state?.doc)return;const key=markKey(state.book.id);save(key,stored(key)===state.page?null:state.page);disableTools();
  if(mode==='pages'){side.replaceChildren();renderOutline(state);}
 });
 full.addEventListener('click',toggleExpanded);
 const jumpStatus=$('#reader-jump-status');
 number.addEventListener('focus',()=>number.select());
 number.addEventListener('pointerdown',event=>{
  if(event.pointerType==='mouse'&&document.activeElement!==number){event.preventDefault();number.focus();number.select();}
 });
 number.addEventListener('input',()=>{number.dataset.editing='true';jumpStatus.textContent='';});
 number.addEventListener('blur',()=>{
  if(state?.doc&&number.dataset.editing){
   delete number.dataset.editing;
   if(number.value.trim())jump(state,number.value,jumpStatus);
   else number.value=displayLabel(state,state.page);
  }
 });
 $('#reader-jump').addEventListener('submit',event=>{
  event.preventDefault();if(!state?.doc)return;
  delete number.dataset.editing;
  if(jump(state,number.value,jumpStatus))view.focus();
 });
 range.addEventListener('input',()=>{number.value=displayLabel(state,Number(range.value));});range.addEventListener('change',()=>go(range.value,0,true));
 let lastArrow=0;
 document.addEventListener('keydown',event=>{
  if(!dialog.open||!state?.doc||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const target=event.target;
  if(target instanceof Element&&target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="spinbutton"],[role="textbox"]'))return;
  const direction=['ArrowLeft','ArrowUp','PageUp'].includes(event.key)?-1:['ArrowRight','ArrowDown','PageDown'].includes(event.key)?1:0;
  if(!direction)return;
  event.preventDefault();
  const now=performance.now();if(event.repeat&&now-lastArrow<170)return;lastArrow=now;
  step(direction);
 });
 window.shoogReader={open,close,getProgress};
})();
