const SESSION_SECONDS=30*60;
const RATE_WINDOW=15*60;
const MAX_ATTEMPTS=5;
const COOKIE='__Host-libadmin';
const KEY_PATTERN=/^[A-Za-z0-9_-]{43}$/;
const ORIGIN_CHECK=request=>request.headers.get('Origin')===ORIGIN;
const adminHeaders={
 ...liveHeaders,'Cache-Control':'private, no-store','X-Robots-Tag':'noindex',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
 'X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'
};
const fail=(error,status)=>Response.json({error},{status,headers:adminHeaders});
const db=(env,sql,...bindings)=>env.DB.prepare(sql).bind(...bindings);
const ownerId=request=>request.headers.get('oai-authenticated-user-id');
const seconds=()=>Math.floor(Date.now()/1000);
const randomKey=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const sameHash=(a,b)=>{
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
};
const cookie=(token,age)=>COOKIE+'='+token+'; Max-Age='+age+'; Path=/; Secure; HttpOnly; SameSite=Strict';
const state=(env)=>db(env,'SELECT owner_id, session_hash, session_until FROM library_admin WHERE singleton = 1').first();
async function sessionToken(request){
 const pairs=(request.headers.get('Cookie')||'').split(';').map(p=>p.trim()).filter(p=>p.startsWith(COOKIE+'='));
 return pairs.length===1&&KEY_PATTERN.test(pairs[0].slice(COOKIE.length+1))?digest(pairs[0].slice(COOKIE.length+1)):null;
}
async function activeSession(request,env,row){
 const token=await sessionToken(request);
 if(!token)return false;
 row??=await state(env);
 return row?.owner_id===ownerId(request)&&row.session_until>seconds()&&sameHash(row.session_hash,token);
}
function adminPage(assetName,method){
 const page=asset(assetName,method);
 for(const [key,value] of Object.entries(adminHeaders))page.headers.set(key,value);
 return page;
}
async function serveAdmin(request,env){
 const role=await identity(request);
 if(role!=='owner')return gate(role);
 const row=await state(env);
 if(row&&row.owner_id!==ownerId(request))return gate('reader');
 return adminPage(await activeSession(request,env,row)?'libadmin.html':row?'liblogin.html':'libsetup.html',request.method);
}
async function adminAPI(request,env,path){
 const method=request.method;
 const role=await identity(request);
 if(role!=='owner')return fail('Номын сангийн админ эрхгүй.',role==='anonymous'?401:403);
 if(method==='POST'&&!ORIGIN_CHECK(request))return fail('Хүсэлтийн эх үүсвэр зөвшөөрөгдөөгүй.',403);
 if(method==='POST'&&(Number(request.headers.get('Content-Length'))>4096||!request.headers.get('Content-Type')?.startsWith('application/json')))return fail('Хүсэлтийн хэлбэр тохирохгүй.',415);
 const ok=(body,status=200,setCookie)=>{
  const r=Response.json(body,{status,headers:adminHeaders});
  if(setCookie)r.headers.set('Set-Cookie',setCookie);
  return r;
 };
 if(path==='/api/libadmin/setup'&&method==='POST'){
  const key=randomKey();
  const row=await db(env,'INSERT INTO library_admin(singleton, owner_id, key_hash) VALUES(1, ?, ?) ON CONFLICT(singleton) DO NOTHING RETURNING singleton',ownerId(request),await digest(key)).first();
  return row?ok({key},201):fail('Түлхүүр аль хэдийн үүссэн байна. Нэвтрэх хуудас руу буцна уу.',409);
 }
 if(path==='/api/libadmin/login'&&method==='POST'){
  let key;try{({key}=await request.json());}catch{return fail('Хүсэлт буруу байна.',400);}
  if(typeof key!=='string'||key.length>128)return fail('Түлхүүрийн хэлбэр буруу байна.',400);
  const now=seconds();
  const row=await db(env,'UPDATE library_admin SET attempts = CASE WHEN window_until <= ? THEN 1 ELSE attempts + 1 END, window_until = CASE WHEN window_until <= ? THEN ? ELSE window_until END WHERE singleton = 1 AND owner_id = ? AND (window_until <= ? OR attempts < ?) RETURNING key_hash',now,now,now+RATE_WINDOW,ownerId(request),now,MAX_ATTEMPTS).first();
  if(!row){
   const existing=await state(env);
   return existing?.owner_id===ownerId(request)?fail('Нэвтрэх оролдлого хэтэрсэн. 15 минутын дараа дахин оролдоно уу.',429):fail('Энэ бүртгэлд админ нэвтрэх эрх байхгүй.',403);
  }
  if(!KEY_PATTERN.test(key)||!sameHash(row.key_hash,await digest(key)))return fail('Нэвтрэх түлхүүр буруу байна.',401);
  const token=randomKey();
  await db(env,'UPDATE library_admin SET session_hash = ?, session_until = ?, attempts = 0, window_until = 0 WHERE singleton = 1 AND owner_id = ?',await digest(token),now+SESSION_SECONDS,ownerId(request)).run();
  return ok({success:true},200,cookie(token,SESSION_SECONDS));
 }
 if(path==='/api/libadmin/logout'&&method==='POST'){
  const token=await sessionToken(request);
  if(token)await db(env,'UPDATE library_admin SET session_hash = NULL, session_until = 0 WHERE singleton = 1 AND owner_id = ? AND session_hash = ?',ownerId(request),token).run();
  return ok({success:true},200,cookie('',0));
 }
 if(path==='/api/libadmin/categories'){
  if(!await activeSession(request,env))return fail('Админ хэсэгт түлхүүрээрээ нэвтэрнэ үү.',401);
  if(method==='GET')return ok({categories:(await categoryState(env,await readBooks(env))).categories});
  if(method==='POST'){
   let input;try{input=await request.json();}catch{return fail('Хүсэлт буруу байна.',400);}
   const name=typeof input?.name==='string'?input.name.normalize('NFC').trim().replace(/\s+/g,' '):'';
   const key=typeKey(name);
   if(!name||name.length>60||/[\p{Cc}\p{Cf}]/u.test(name)||key===typeKey(UNCATEGORIZED)||!['add','remove'].includes(input?.action))return fail('Төрлийн нэр эсвэл үйлдлийг шалгана уу.',400);
   const current=await categoryState(env,await readBooks(env));
   const previous=current.categories.find(n=>typeKey(n)===key);
   if(input.action==='add'&&previous)return fail('Ийм нэртэй төрөл байна.',409);
   if(input.action==='remove'&&!previous)return fail('Энэ төрөл жагсаалтад алга.',404);
   await db(env,'INSERT INTO library_category(type_key,name,active) VALUES(?,?,?) ON CONFLICT(type_key) DO UPDATE SET name=excluded.name, active=excluded.active',key,previous||name,input.action==='add'?1:0).run();
   return ok({success:true});
  }
 }
 return fail('Хүсэлт олдсонгүй.',404);
}
