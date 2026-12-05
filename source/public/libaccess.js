'use strict';
const status=document.querySelector('#auth-status');
const make=document.querySelector('#make-key');
const keyDisplay=document.querySelector('#new-key');
const login=document.querySelector('#login-form');
const report=(text,bad=false)=>{status.textContent=text;status.dataset.error=String(bad);};
async function action(name,body={}){
 const response=await fetch('/api/libadmin/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(data.error||'Үйлдлийг гүйцэтгэж чадсангүй. Дахин оролдоно уу.');
 return data;
}
if(make){
 make.addEventListener('click',async()=>{
  make.disabled=true;report('');
  try{
   const result=await action('setup');keyDisplay.value=result.key;
   make.hidden=true;document.querySelector('#show-key').hidden=false;keyDisplay.focus();keyDisplay.select();
  }catch(error){make.disabled=false;report(error.message,true);}
 });
 document.querySelector('#copy-key').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(keyDisplay.value);report('Түлхүүрийг хууллаа. Нууц үгийн менежертээ хадгалаарай.');}
  catch{keyDisplay.select();report('Түлхүүрийг сонголоо. Ctrl+C дарж хуулна уу.');}
 });
 addEventListener('pagehide',()=>{keyDisplay.value='';});
}
if(login)login.addEventListener('submit',async event=>{
 event.preventDefault();
 const button=login.querySelector('button');button.disabled=true;report('Шалгаж байна…');
 const field=login.elements.key;
 try{await action('login',{key:field.value.trim()});login.reset();location.replace('/libadmin');}
 catch(error){field.focus();field.select();report(error.message,true);button.disabled=false;}
});
