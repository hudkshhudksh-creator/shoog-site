const MAX_BYTES=40*1024*1024;
const ORIGIN='https://shoog-120-cinematic.hudkshhudksh.chatgpt.site';
const OWNER_EMAIL_DIGEST='3d9422a68f3931d5f689280136a9300090c96dbf9622b8c9d5b8dedac8c49628';
const PREFIX='library/v1/';
const SIGNIN='/signin-with-chatgpt?return_to=%2Flibadmin';
const ID_PATTERN=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const baseHeaders={'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};
const liveHeaders={...baseHeaders,'Cache-Control':'no-store'};
function json(value,status=200){
 return Response.json(value,{status,headers:liveHeaders});
}
async function identity(request){
 const id=request.headers.get('oai-authenticated-user-id');
 const email=request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
 if(!id||!email)return 'anonymous';
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email));
 const digest=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
 return digest===OWNER_EMAIL_DIGEST?'owner':'reader';
}
function asset(name,method){
 const record=ASSETS[name];
 if(!record||!Object.hasOwn(ASSETS,name))return new Response('Олдсонгүй',{status:404,headers:liveHeaders});
 const [type,b64,zipped]=record;
 const bytes=method==='HEAD'?null:Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 const body=bytes&&zipped?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes;
 return new Response(body,{headers:{...baseHeaders,'Content-Type':type,'Cache-Control':(type.startsWith('image/')||name.startsWith('pdfjs/'))?'public,max-age=3600':'no-cache'}});
}
function gate(role){
 const sign=role==='anonymous'?'<a class="sign" href="'+SIGNIN+'" target="_top">ChatGPT бүртгэлээр нэвтрэх</a>':'<a class="sign" href="/signout-with-chatgpt?return_to=%2Flibadmin" target="_top">Өөр бүртгэлээр нэвтрэх</a>';
 return new Response('<!doctype html><html lang="mn"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Номын сангийн удирдлага</title><link rel="stylesheet" href="/libadmin.css"><main class="wrap"><p class="eyebrow">НОМЫН САНГИЙН УДИРДЛАГА</p><h1>Админ нэвтрэх</h1><p class="intro">Зөвхөн сайтын эзэмшигч PDF ном нийтлэх эрхтэй.</p>'+sign+' <a href="/library.html">Номын сан руу буцах</a></main></html>',{status:role==='anonymous'?200:403,headers:{...liveHeaders,'Content-Type':'text/html; charset=utf-8'}});
}
function bookFromObject(obj){
 const id=obj.key.slice(PREFIX.length);
 const m=obj.customMetadata;
 if(!ID_PATTERN.test(id)||!m?.title||!m?.category)return null;
 return {id,title:m.title,category:m.category,source:m.source||'',description:m.description||'',size:obj.size,publishedAt:obj.uploaded.toISOString()};
}
async function readBooks(env,{includeDeleted=false}={}){
 if(!env.BUCKET)throw Error('Missing library bucket');
 const books=[];
 const states=new Map((await db(env,'SELECT * FROM library_book_state').all()).results.map(row=>[row.id,row]));
 let cursor;
 do{
  const page=await env.BUCKET.list({prefix:PREFIX,limit:200,cursor,include:['customMetadata']});
  for(const obj of page.objects){
   const original=bookFromObject(obj);
   if(!original)continue;
   const book=overlay(original,states.get(original.id));
   if(includeDeleted||!book.deletedAt)books.push(book);
  }
  cursor=page.truncated?page.cursor:undefined;
 }while(cursor);
 books.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.id.localeCompare(b.id));
 return books;
}
const UNCATEGORIZED='Ангилаагүй';
const DEFAULT_CATEGORIES=['Хууль, эрх зүй','Эрүүл мэнд'];
const typeKey=name=>String(name).normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('mn');
async function categoryState(env,books){
 const rows=(await db(env,'SELECT type_key, name, active FROM library_category').all()).results;
 const types=new Map(DEFAULT_CATEGORIES.map(n=>[typeKey(n),n]));
 for(const book of books){const key=typeKey(book.category);if(key!==typeKey(UNCATEGORIZED)&&!types.has(key))types.set(key,book.category);}
 const inactive=new Set();
 for(const row of rows){
  if(row.active===1)types.set(row.type_key,row.name);else{types.delete(row.type_key);inactive.add(row.type_key);}
 }
 return {types,inactive,categories:[...types.values()].sort((a,b)=>a.localeCompare(b,'mn'))};
}
async function listBooks(env){
 const books=await readBooks(env);
 const {types,inactive,categories}=await categoryState(env,books);
 return json({
  books:books.map(({revision,deletedAt,fileKey,...b})=>({...b,category:types.get(typeKey(b.category))||UNCATEGORIZED})),
  categories,inactive:[...inactive]
 });
}
const trim=(form,key)=>String(form.get(key)||'').normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
async function addBook(request,env){
 const role=await identity(request);
 if(role!=='owner')return json({error:'Ном нэмэх админ эрх байхгүй.'},role==='anonymous'?401:403);
 if(!ORIGIN_CHECK(request))return json({error:'Хүсэлт зөвшөөрөгдсөн сайтаас ирээгүй.'},403);
 if(!await activeSession(request,env))return fail('Админ хэсэгт түлхүүрээрээ нэвтэрнэ үү.',401);
 if(!env.BUCKET)return json({error:'Номын хадгалалт идэвхгүй байна.'},503);
 if(Number(request.headers.get('Content-Length'))>MAX_BYTES+65536)return json({error:'PDF файл 40 МБ-аас хэтэрсэн байна.'},413);
 if(!request.headers.get('Content-Type')?.toLowerCase().startsWith('multipart/form-data;'))return json({error:'Файл илгээх хэлбэр буруу байна.'},415);
 let form;
 try{form=await request.formData();}catch{return json({error:'Файлыг хүлээж чадсангүй. Дахин оролдоно уу.'},400);}
 const title=trim(form,'title'),category=trim(form,'category'),source=trim(form,'source'),description=trim(form,'description');
 if(!title||!category||title.length>150||category.length>60||source.length>120||description.length>230)return json({error:'Номын нэр, төрлийг бөглөж, талбарын тэмдэгтийн хязгаарыг мөрдөнө үү.'},400);
 if(form.get('permission')!=='yes')return json({error:'Түгээх эрхтэй гэдгээ баталгаажуулна уу.'},400);
 const file=form.get('pdf');
 const issue=await validatePDF(file);
 if(issue)return json({error:issue[0]},issue[1]);
 const {types}=await categoryState(env,await readBooks(env));
 const activeCategory=types.get(typeKey(category));
 if(!activeCategory)return json({error:'Сонгосон төрөл идэвхгүй байна. Төрлийн жагсаалтаас дахин сонгоно уу.'},409);
 const customMetadata={title,category:activeCategory,source,description};
 if(new TextEncoder().encode(JSON.stringify(customMetadata)).length>1700)return json({error:'Номын мэдээлэл хэт урт байна. Тайлбарыг товчилно уу.'},400);
 const id=crypto.randomUUID();
 const obj=await env.BUCKET.put(PREFIX+id,file,{customMetadata,httpMetadata:{contentType:'application/pdf'}});
 if(!obj)throw Error('No stored object returned');
 return json({book:bookFromObject(obj)},201);
}
async function readBook(id,method,env){
 if(!env.BUCKET)return new Response('Номын хадгалалт идэвхгүй байна.',{status:503,headers:liveHeaders});
 const row=await db(env,'SELECT title, file_key, deleted_at FROM library_book_state WHERE id = ?',id).first();
 if(row?.deleted_at)return new Response('PDF олдсонгүй.',{status:404,headers:liveHeaders});
 const key=row?.file_key||PREFIX+id;
 const obj=await (method==='HEAD'?env.BUCKET.head(key):env.BUCKET.get(key));
 if(!obj||(!row?.file_key&&!bookFromObject(obj)))return new Response('PDF олдсонгүй.',{status:404,headers:liveHeaders});
 const filename=(row?.title||obj.customMetadata?.title||'Ном').replace(/[\\/]/g,' ').slice(0,120)+'.pdf';
 const encoded=encodeURIComponent(filename.toWellFormed()).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 return new Response(method==='HEAD'?null:obj.body,{headers:{...baseHeaders,'Content-Type':'application/pdf','Content-Disposition':"inline; filename=\"book.pdf\"; filename*=UTF-8''"+encoded,'Cache-Control':'private, no-store','Content-Length':String(obj.size)}});
}
export default {async fetch(request,env){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(path==='/api/library/books'){
  try{
   if(method==='POST')return await addBook(request,env);
   if(method==='GET')return await listBooks(env);
   return new Response(null,{status:405,headers:{Allow:'GET, POST',...liveHeaders}});
  }catch(error){console.error('Library storage request failed',error?.name);return json({error:'Номын сан түр ажиллахгүй байна. Дахин оролдоно уу.'},503);}
 }
 if(path==='/api/libadmin/books'||path.startsWith('/api/libadmin/books/')){
  try{return await manageBooks(request,env,path);}catch(error){console.error('Book management failed',error?.name);return fail('Номын удирдлага түр ажиллахгүй байна. Дахин оролдоно уу.',503);}
 }
 if(path.startsWith('/api/libadmin/')){
  try{return await adminAPI(request,env,path);}catch(error){console.error('Admin operation failed',error?.name);return fail('Админ хэсэг түр ажиллахгүй байна. Дахин оролдоно уу.',503);}
 }
 if(method!=='GET'&&method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD',...liveHeaders}});
 if(path==='/libadmin'||path==='/libadmin/'||path==='/libadmin.html'){
  try{return await serveAdmin(request,env);}catch(error){console.error('Admin page unavailable',error?.name);return fail('Админ хэсэг түр ажиллахгүй байна. Дахин оролдоно уу.',503);}
 }
 if(path==='/liblogin.html'||path==='/libsetup.html')return new Response('Олдсонгүй',{status:404,headers:liveHeaders});
 const bookMatch=path.match(/^\/library-files\/([0-9a-f-]+)\.pdf$/);
 if(bookMatch&&ID_PATTERN.test(bookMatch[1])){
  try{return await readBook(bookMatch[1],method,env);}catch(error){console.error('PDF read failed',error?.name);return new Response('PDF-ийг уншиж чадсангүй.',{status:503,headers:liveHeaders});}
 }
 return asset(path==='/'?'index.html':path==='/library'?'library.html':path.slice(1),method);
}};
