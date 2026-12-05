'use strict';
const $ = s => document.querySelector(s);
const qs = s => [...document.querySelectorAll(s)];
const state = matchMedia('(prefers-reduced-motion: reduce)');
const trigger = $('#menu'), nav = $('#navigation');
function closeMenu(){ trigger.setAttribute('aria-expanded','false'); nav.classList.remove('shown'); }
trigger.addEventListener('click', () => { const open = trigger.getAttribute('aria-expanded') !== 'true'; trigger.setAttribute('aria-expanded', String(open)); nav.classList.toggle('shown',open); });
nav.addEventListener('click', e => { if(e.target.closest('a')) closeMenu(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape' && nav.classList.contains('shown')) { closeMenu(); trigger.focus(); } });
const chapters = [
 ['Тусгай дивизион байгуулагдав','1967 оны н/167 дугаар тушаалаар анх байгуулагдсан.'],
 ['Армийн артиллерийн тусгай хороо','Ангийн түүхэн замналд тусгай хорооны нэрээр тэмдэглэгдсэн үе.'],
 ['Армийн артиллерийн бригад','Бригадын зохион байгуулалтад шилжсэн үе.'],
 ['Армийн хадгалах бааз','Ангийн зохион байгуулалт өөрчлөгдсөн үе.'],
 ['Артиллерийн тусгай хороо','Тусгай хорооны нэрээр тэмдэглэгдсэн үе.'],
 ['Артиллерийн бригад','Бригадын зохион байгуулалтад шилжсэн үе.'],
 ['Зэвсэгт хүчний артиллерийн тусгай хороо','Ангийн замналд тусгай хорооны нэрээр тэмдэглэгдсэн үе.'],
 ['Артиллерийн тусгай хороо','Энэ товчоонд багтсан хамгийн сүүлийн он.']
];
const buttons = qs('.chronicle-years button');
function show(i){
 const year = buttons[i].textContent;
 buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
 $('#bigyear').textContent = year;
 $('#yearlabel').textContent = year + ' ОН';
 $('#event').textContent = chapters[i][0];
 $('#description').textContent = chapters[i][1];
 if(!state.matches && $('#bigyear').animate)
   $('#bigyear').animate([{transform:'translateY(.12em)',opacity:.45},{transform:'translateY(0)',opacity:1}],{duration:310,easing:'ease-out'});
}
buttons.forEach((b,i)=>{
 b.addEventListener('click',()=>show(i));
 b.addEventListener('keydown',e=>{
  const j=['ArrowRight','ArrowDown'].includes(e.key)?(i+1)%buttons.length:['ArrowLeft','ArrowUp'].includes(e.key)?(i+buttons.length-1)%buttons.length:-1;
  if(j<0)return;e.preventDefault();buttons[j].focus();show(j);
 });
});
const shell=$('.shell');
const shadeHeader=()=>shell.classList.toggle('scrolled',scrollY>20);
addEventListener('scroll',shadeHeader,{passive:true});
shadeHeader();
