const REVISION_PREFIX='library-revisions/v1/';
function overlay(original,row){
 if(!row)return {...original,revision:0,deletedAt:null,fileKey:null,updatedAt:original.publishedAt};
 return {...original,title:row.title,category:row.category,source:row.source,description:row.description,size:row.size,
  revision:row.revision,deletedAt:row.deleted_at?new Date(row.deleted_at*1000).toISOString():null,fileKey:row.file_key,updatedAt:new Date(row.updated_at*1000).toISOString()};
}
async function validatePDF(file){
 if(!(file instanceof File)||!/\.pdf$/i.test(file.name)||file.size<12)return ['PDF файл сонгоно уу.',400];
 if(file.size>MAX_BYTES)return ['PDF файл 40 МБ-аас хэтэрсэн байна.',413];
 const decode=new TextDecoder();
 const signature=decode.decode(await file.slice(0,8).arrayBuffer());
 const tail=decode.decode(await file.slice(Math.max(0,file.size-2048)).arrayBuffer());
 return !/^%PDF-\d\.\d/.test(signature)||!/%%EOF\s*$/.test(tail)?['Сонгосон файл бүрэн PDF биш байна.',415]:null;
}
function managedJSON(data,status=200){return Response.json(data,{status,headers:adminHeaders});}
const serialize=({fileKey,...book})=>book;
const conflict=()=>fail('Энэ ном өөр цонхонд шинэчлэгдсэн байна. Жагсаалтаа шинэчлээд дахин оролдоно уу.',409);
async function writeState(env,book,expected,deletedAt){
 const values=[book.id,book.title,book.category,book.source,book.description,book.fileKey,book.size,seconds(),deletedAt];
 return db(env,`INSERT INTO library_book_state(id, revision, title, category, source, description, file_key, size, updated_at, deleted_at)
 VALUES(?,1,?,?,?,?,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET revision=library_book_state.revision+1,title=excluded.title,category=excluded.category,source=excluded.source,description=excluded.description,file_key=excluded.file_key,size=excluded.size,updated_at=excluded.updated_at,deleted_at=excluded.deleted_at
 WHERE library_book_state.revision=? RETURNING *`,...values,expected).first();
}
async function manageBooks(request,env,path){
 const role=await identity(request),method=request.method;
 if(role!=='owner')return fail('Номын сангийн админ эрхгүй.',role==='anonymous'?401:403);
 if(method==='POST'&&!ORIGIN_CHECK(request))return fail('Хүсэлтийн эх үүсвэр зөвшөөрөгдөөгүй.',403);
 if(!await activeSession(request,env))return fail('Админ хэсэгт түлхүүрээрээ нэвтэрнэ үү.',401);
 if(!env.BUCKET)return fail('Номын хадгалалт идэвхгүй байна.',503);
 if(path==='/api/libadmin/books'&&method==='GET'){
  const books=await readBooks(env,{includeDeleted:true});
  const {types}=await categoryState(env,books.filter(b=>!b.deletedAt));
  return managedJSON({books:books.map(book=>({...serialize(book),displayCategory:types.get(typeKey(book.category))||UNCATEGORIZED}))});
 }
 const match=path.match(/^\/api\/libadmin\/books\/([^/]+)\/(edit|trash|restore)$/);
 if(!match||!ID_PATTERN.test(match[1])||method!=='POST')return fail('Хүсэлт олдсонгүй.',404);
 const [,id,action]=match;
 const originalObject=await env.BUCKET.head(PREFIX+id);
 const original=originalObject&&bookFromObject(originalObject);
 if(!original)return fail('Ном олдсонгүй.',404);
 const stateRow=await db(env,'SELECT * FROM library_book_state WHERE id = ?',id).first();
 const current=overlay(original,stateRow);
 const contentType=request.headers.get('Content-Type')||'';
 if(action!=='edit'){
  if(!contentType.startsWith('application/json')||Number(request.headers.get('Content-Length'))>4096)return fail('Хүсэлтийн хэлбэр тохирохгүй.',415);
  let input;
  try{input=await request.json();}catch{return fail('Хүсэлт буруу байна.',400);}
  if(!Number.isSafeInteger(input?.revision)||input.revision!==current.revision)return conflict();
  if((action==='trash')===Boolean(current.deletedAt))return conflict();
  const row=await writeState(env,current,current.revision,action==='trash'?seconds():null);
  return row?managedJSON({book:serialize(overlay(original,row))}):conflict();
 }
 if(current.deletedAt)return fail('Номыг засахаасаа өмнө хогийн савнаас сэргээнэ үү.',409);
 if(!contentType.toLowerCase().startsWith('multipart/form-data;'))return fail('Файл илгээх хэлбэр буруу байна.',415);
 if(Number(request.headers.get('Content-Length'))>MAX_BYTES+65536)return fail('PDF файл 40 МБ-аас хэтэрсэн байна.',413);
 let form;
 try{form=await request.formData();}catch{return fail('Мэдээллийг хүлээж чадсангүй. Дахин оролдоно уу.',400);}
 if(form.get('revision')!==String(current.revision))return conflict();
 const title=trim(form,'title'),category=trim(form,'category'),source=trim(form,'source'),description=trim(form,'description');
 if(!title||!category||title.length>150||category.length>60||source.length>120||description.length>230)return fail('Номын нэр, төрлийг бөглөж, тэмдэгтийн хязгаарыг мөрдөнө үү.',400);
 const {types}=await categoryState(env,await readBooks(env));
 const active=types.get(typeKey(category));
 if(!active&&category!==UNCATEGORIZED)return fail('Сонгосон төрөл идэвхгүй байна.',409);
 const categoryValue=active||(typeKey(current.category)===typeKey(UNCATEGORIZED)||types.has(typeKey(current.category))?UNCATEGORIZED:current.category);
 const file=form.get('pdf'),replacement=file instanceof File&&Boolean(file.name||file.size);
 if(replacement){
  if(form.get('permission')!=='yes')return fail('Шинэ PDF түгээх эрхтэй гэдгээ баталгаажуулна уу.',400);
  const issue=await validatePDF(file);if(issue)return fail(...issue);
 }else if(file!==null&&file!==''&&!(file instanceof File)){
  return fail('Файл илгээх хэлбэр буруу байна.',400);
 }
 let replacementKey=null;
 if(replacement){
  replacementKey=REVISION_PREFIX+id+'/'+crypto.randomUUID();
  const object=await env.BUCKET.put(replacementKey,file,{httpMetadata:{contentType:'application/pdf'}});
  if(!object)throw Error('Replacement storage failed');
 }
 const next={...current,title,category:categoryValue,source,description,fileKey:replacementKey||current.fileKey,size:replacement?file.size:current.size};
 const row=await writeState(env,next,current.revision,null);
 if(!row){
  if(replacementKey)try{await env.BUCKET.delete(replacementKey);}catch(error){console.error('Replacement cleanup failed',error?.name);}
  return conflict();
 }
 if(replacementKey&&current.fileKey)try{await env.BUCKET.delete(current.fileKey);}catch(error){console.error('Old replacement cleanup failed',error?.name);}
 return managedJSON({book:serialize(overlay(original,row))});
}
