'use strict';
const $=s=>document.querySelector(s),dialog=$('#book-editor'),form=$('#upload-form'),file=$('#pdf'),drop=$('#file-drop'),publish=$('#publish'),category=form.elements.category,bookList=$('#books-list'),search=$('#search-books'),filter=$('#book-filter'),categoryForm=$('#category-form'),limit=40*1024*1024;
let books=[],types=[],editing=null,opener=null,busy=false;
let typesState='loading', typesPending=null, typesIssue='', signedOut=false;
const normalize=s=>String(s).normalize('NFC').toLocaleLowerCase('mn');
function note(target,text,error=false){const n=$(target);n.textContent=text;n.dataset.error=String(error);}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,cls){const b=node('button',text,cls);b.type='button';return b;}
const pdfLink=id=>'/library-files/'+id+'.pdf';
const size=bytes=>new Intl.NumberFormat('mn',{maximumFractionDigits:1}).format(bytes/1024/1024)+' МБ';
const date=value=>new Date(value).toLocaleDateString('mn',{year:'numeric',month:'2-digit',day:'2-digit'});
async function request(url,body){
 const options=body instanceof FormData?{method:'POST',body}:body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{};
 const controller=body?null:new AbortController();
 const timer=controller?setTimeout(()=>controller.abort(),9000):null;
 let response;
 try{response=await fetch(url,{...options,cache:'no-store',...(controller?{signal:controller.signal}:{})});}
 catch(error){if(controller?.signal.aborted)throw Error('Хариу удаж байна. Дахин ачаална уу.');throw Error('Холболт тасарсан байна. Дахин оролдоно уу.');}
 finally{if(timer)clearTimeout(timer);}
 if(response.status===401||response.status===403||response.redirected){
  signedOut=true;
  $('#dashboard-sign-in').hidden=false;
  if(dialog.open)updateEditorTypes();
  const error=Error('Админ нэвтрэх хугацаа дууссан эсвэл эрх баталгаажаагүй байна. Дахин нэвтэрнэ үү.');error.status=401;throw error;
 }
 const result=await response.json().catch(()=>({}));
 if(!response.ok){const error=Error(result.error||'Үйлдлийг гүйцэтгэж чадсангүй. Дахин оролдоно уу.');error.status=response.status;throw error;}
 return result;
}
function selected(){
 const f=file.files[0];
 file.setCustomValidity(f&&(!/\.pdf$/i.test(f.name)||f.size>limit||!f.size)?'40 МБ хүртэл хэмжээтэй PDF файл сонгоно уу.':'');
 $('#file-prompt').textContent=f?'Сонгосон файл':editing?'Шинэ PDF сонгох эсвэл энд чирж оруулах':'PDF файл сонгох эсвэл энд чирж оруулах';
 $('#file-info').textContent=f?f.name+' · '+size(f.size):editing?'Сонгохгүй бол одоогийн PDF хэвээр үлдэнэ.':'Нэг PDF файл · 40 МБ хүртэл';
 if(f&&!editing&&!form.elements.title.value.trim())form.elements.title.value=f.name.replace(/\.pdf$/i,'').replace(/_+/g,' ').slice(0,150);
 $('#permission-label').hidden=Boolean(editing&&!f);
 form.elements.permission.required=!editing||Boolean(f);
 if(!f)form.elements.permission.checked=false;
 return !(f&&file.validationMessage);
}
file.addEventListener('change',()=>{note('#upload-status','');if(!selected())file.reportValidity();});
for(const event of ['dragenter','dragover'])drop.addEventListener(event,e=>{e.preventDefault();if(!busy)drop.classList.add('active');});
drop.addEventListener('dragleave',e=>{if(!drop.contains(e.relatedTarget))drop.classList.remove('active');});
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('active');if(busy)return;if(e.dataTransfer.files.length!==1){note('#upload-status','Нэг удаад нэг PDF файл оруулна уу.',true);return;}file.files=e.dataTransfer.files;file.dispatchEvent(new Event('change'));});
function updateEditorTypes(wanted=category.value){
 const help=$('#editor-help'),status=$('#editor-type-status');
 $('#retry-types').hidden=signedOut||typesState!=='error';
 $('#go-types').hidden=signedOut||typesState!=='ready'||Boolean(types.length)||Boolean(editing);
 $('#editor-sign-in').hidden=!signedOut;
 const ready=!signedOut&&typesState==='ready'&&(Boolean(types.length)||Boolean(editing));
 if(ready)options(wanted);
 else category.replaceChildren(new Option(typesState==='loading'?'Төрөл ачаалж байна…':'Төрөл сонгох',''));
 category.disabled=!ready;
 publish.disabled=busy||!ready;
 status.textContent=signedOut?'Админ эрхээ дахин баталгаажуулна уу.':typesState==='loading'?'Номын төрлүүдийг ачаалж байна…':typesState==='error'?typesIssue:ready?'':'Ном нэмэхийн өмнө дор хаяж нэг төрөл үүсгэнэ үү.';
 help.hidden=!status.textContent;
}
function options(wanted=''){
 const names=editing?[...new Set([...types,'Ангилаагүй'])]:types;
 category.replaceChildren(new Option('Төрөл сонгох',''),...names.map(n=>new Option(n,n)));
 category.value=names.includes(wanted)?wanted:'';
}
function openEditor(book,button){
 editing=book;opener=button;form.reset();note('#upload-status','');
 $('#editor-title').textContent=book?'Ном засах':'Шинэ ном нэмэх';
 publish.textContent=book?'Өөрчлөлт хадгалах':'Ном нийтлэх';
 file.required=!book;
 if(book){
  form.elements.revision.value=String(book.revision);
  for(const name of ['title','source','description'])form.elements[name].value=book[name]||'';
 }
 updateEditorTypes(book?.displayCategory||'');
 $('#current-file').hidden=!book;
 $('#current-file').textContent=book?'Одоогийн PDF · '+size(book.size):'';
 selected();dialog.showModal();form.elements.title.focus();
 if(typesState==='error'&&!signedOut)refreshTypes().catch(()=>{});
}
$('#new-book').addEventListener('click',e=>openEditor(null,e.currentTarget));
$('#editor-close').addEventListener('click',()=>{if(!busy)dialog.close();});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
dialog.addEventListener('close',()=>{form.reset();editing=null;if(opener?.isConnected)opener.focus();});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||publish.disabled||!selected()||!form.reportValidity())return;
 const data=new FormData(form),book=editing;
 busy=true;publish.disabled=true;$('#editor-close').disabled=true;note('#upload-status','Хадгалж байна…');
 try{
  const result=await request(book?'/api/libadmin/books/'+book.id+'/edit':'/api/library/books',data);
  busy=false;dialog.close();
  if(filter.value==='trash')filter.value='active';
  if(!book)search.value='';
  note('#book-status',book?'«'+result.book.title+'» номын өөрчлөлтийг хадгаллаа.':'«'+result.book.title+'» номыг нийтэллээ.');
  try{await refreshBooks();if(book)bookList.querySelector('[data-book-id="'+book.id+'"] .edit-book')?.focus();}catch{note('#book-status','Өөрчлөлтийг хадгалсан. Жагсаалтаа шинэчлэхийн тулд хуудсыг дахин ачаална уу.');}
 }catch(error){note('#upload-status',error.message,true);}finally{busy=false;$('#editor-close').disabled=false;if(dialog.open)updateEditorTypes();}
});
async function changeState(book,action,trigger){
 if(action==='trash'&&!confirm('«'+book.title+'» номыг хогийн сав руу зөөх үү? Уншигчид уг PDF-ийг нээх боломжгүй болно. Дараа нь сэргээж болно.'))return;
 trigger.disabled=true;
 try{
  await request('/api/libadmin/books/'+book.id+'/'+action,{revision:book.revision});
  await refreshBooks();note('#book-status',action==='trash'?'«'+book.title+'» номыг хогийн сав руу зөөлөө.':'«'+book.title+'» номыг сэргээж, дахин нийтэллээ.');
  filter.focus();
 }catch(error){if(error.status===409)try{await refreshBooks();}catch{}note('#book-status',error.message,true);}finally{trigger.disabled=false;}
}
function row(book){
 const li=node('li',undefined,'book-row'),body=node('div'),actions=node('div',undefined,'book-actions'),badge=node('span','PDF','file-symbol');
 badge.setAttribute('aria-hidden','true');li.dataset.bookId=book.id;
 const meta=[book.displayCategory,book.source,size(book.size),book.deletedAt?'Устгасан: '+date(book.deletedAt):'Шинэчилсэн: '+date(book.updatedAt)].filter(Boolean);
 body.append(node('h3',book.title),node('p',meta.join(' · ')));
 if(book.deletedAt){
  const restore=button('Сэргээх','quiet');restore.setAttribute('aria-label',book.title+' номыг сэргээх');restore.addEventListener('click',()=>changeState(book,'restore',restore));actions.append(restore);
 }else{
  const a=node('a','PDF үзэх'),edit=button('Засах / PDF солих','quiet edit-book'),trash=button('Устгах','remove-type');
  a.href=pdfLink(book.id);a.target='_blank';a.rel='noopener';a.setAttribute('aria-label',book.title+' PDF үзэх');
  edit.setAttribute('aria-label',book.title+' номыг засах эсвэл PDF солих');edit.addEventListener('click',()=>openEditor(book,edit));
  trash.setAttribute('aria-label',book.title+' номыг устгах');trash.addEventListener('click',()=>changeState(book,'trash',trash));actions.append(a,edit,trash);
 }
 li.append(badge,body,actions);return li;
}
function render(){
 const active=books.filter(b=>!b.deletedAt).length;
 $('#total-stat').textContent=books.length;$('#active-stat').textContent=active;$('#trash-stat').textContent=books.length-active;
 const terms=normalize(search.value).trim().split(/\s+/).filter(Boolean);
 const items=books.filter(b=>(filter.value==='all'||Boolean(b.deletedAt)===(filter.value==='trash'))&&terms.every(t=>normalize([b.title,b.source,b.displayCategory,b.description].join(' ')).includes(t)));
 $('#books-count').textContent=items.length+' ном';
 bookList.replaceChildren(...items.map(row));
 if(!items.length)bookList.append(node('li',terms.length?'Хайлтаар ном олдсонгүй.':filter.value==='trash'?'Хогийн сав хоосон байна.':'Энэ жагсаалтад PDF ном алга.','muted'));
}
async function refreshBooks(){const data=await request('/api/libadmin/books');books=data.books;render();}
search.addEventListener('input',render);filter.addEventListener('change',render);
const adminTypeAPI='/api/libadmin/categories';
function refreshTypes(){
 if(typesPending)return typesPending;
 typesState='loading';
 if(dialog.open)updateEditorTypes();
 typesPending=(async()=>{
  try{
   const result=await request(adminTypeAPI);
   if(!Array.isArray(result.categories))throw Error('Төрлийн жагсаалтыг уншиж чадсангүй. Дахин ачаална уу.');
   types=result.categories;typesState='ready';renderTypes();
  }catch(error){typesState='error';typesIssue=error.message;throw error;}
  finally{typesPending=null;if(dialog.open)updateEditorTypes(editing?.displayCategory||category.value);}
 })();
 return typesPending;
}
$('#retry-types').addEventListener('click',()=>refreshTypes().catch(error=>note('#category-status',error.message,true)));
$('#go-types').addEventListener('click',()=>{dialog.close();$('#category-panel').open=true;$('#new-type').focus();});
function renderTypes(){
 const list=$('#category-list');list.replaceChildren();
 if(!types.length)list.append(node('li','Номын төрөл алга. Эхлээд төрөл нэмнэ үү.'));
 for(const name of types){
  const row=node('li',undefined,'category-row'),remove=button('Хасах','remove-type');
  remove.setAttribute('aria-label',name+' төрлийг хасах');
  remove.addEventListener('click',async()=>{
   if(!confirm('«'+name+'» төрлийг хасах уу? Тус төрлийн номууд устахгүй.'))return;
   remove.disabled=true;
   try{await request(adminTypeAPI,{action:'remove',name});await Promise.all([refreshTypes(),refreshBooks()]);note('#category-status','«'+name+'» төрлийг хаслаа.');}
   catch(error){note('#category-status',error.message,true);remove.disabled=false;}
  });
  row.append(node('span',name),remove);list.append(row);
 }
}
categoryForm.addEventListener('submit',async e=>{
 e.preventDefault();const submit=categoryForm.querySelector('button');submit.disabled=true;
 const name=categoryForm.elements.name.value.trim();
 try{await request(adminTypeAPI,{action:'add',name});categoryForm.reset();await Promise.all([refreshTypes(),refreshBooks()]);note('#category-status','«'+name+'» төрлийг нэмлээ.');}
 catch(error){note('#category-status',error.message,true);}finally{submit.disabled=false;}
});
$('#admin-logout').addEventListener('click',async e=>{
 const trigger=e.currentTarget;trigger.disabled=true;
 try{await request('/api/libadmin/logout',{});location.replace('/libadmin');}catch(error){note('#book-status',error.message,true);trigger.disabled=false;}
});
refreshBooks().catch(error=>{note('#book-status',error.message,true);$('#books-count').textContent='';});
refreshTypes().catch(error=>{note('#category-status',error.message,true);if(signedOut)note('#book-status',error.message,true);});
