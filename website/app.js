document.documentElement.classList.add('js');
const $ = s=>document.querySelector(s);
const chapters=[...document.querySelectorAll('.chapter')];
const dialog=$('#search-dialog');
let activeChapter=null, observer=null, searchIndex=null, searchRequest=null;
let progressFrame=0, navigationFrame=0;
const searchInput=$('#search-input');
const searchStatus=$('#search-status');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const escapeHTML=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const remember=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
const mobile=matchMedia('(max-width:780px)');
function syncDrawer(){ $('#sidebar').inert=mobile.matches&&!document.body.classList.contains('menu-open'); }
mobile.addEventListener('change',()=>{if(!mobile.matches)closeMenu();syncDrawer()});
function closeMenu(restoreFocus=true){const wasOpen=document.body.classList.contains('menu-open');document.body.classList.remove('menu-open');$('#drawer-close').hidden=true;$('#menu').setAttribute('aria-expanded','false');syncDrawer();if(wasOpen&&mobile.matches&&restoreFocus)$('#menu').focus();}
function currentHeading(id){document.querySelectorAll('.nav-sub,.page-toc a').forEach(a=>{const current=a.hash==='#'+id;a.classList.toggle('current',current);if(current)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});}
function progress(){if(!activeChapter)return;const rect=activeChapter.getBoundingClientRect();const height=activeChapter.scrollHeight-innerHeight+100;const percent=height<=0?100:Math.max(0,Math.min(100,Math.round((100-rect.top)/height*100)));$('#progress-label').textContent=`已读 ${percent}%`;$('#progress-fill').style.width=percent+'%';}
function scheduleProgress(){
 if(progressFrame)return;
 progressFrame=requestAnimationFrame(()=>{progressFrame=0;progress()});
}
function navigate(moveFocus=false){
 let id;try{id=decodeURIComponent(location.hash.slice(1))}catch{id='intro'}
 if(id==='reading'&&activeChapter){$('#reading').focus();scrollTo({top:0,behavior:'instant'});return}
 if(!id||id==='reading') id='intro';
 const target=document.getElementById(id);
 const chapter=target?.closest('.chapter')||chapters[0];
 if(chapter!==activeChapter){
  activeChapter=chapter;
  chapters.forEach(c=>c.hidden=c!==chapter);
  document.querySelectorAll('[data-chapter]').forEach(a=>{const selected=a.dataset.chapter===chapter.id;a.classList.toggle('active',selected);if(selected){a.setAttribute('aria-current','page');a.closest('details').open=true}else a.removeAttribute('aria-current')});
  $('#breadcrumb').textContent=chapter.dataset.title;
  $('#read-time').textContent=`约 ${Math.max(1,Math.ceil(chapter.textContent.length/450))} 分钟`;
  document.title=`${chapter.dataset.title} · JLUCS Speedrun`;
  const headings=[...chapter.querySelectorAll('h2,h3')];
  $('#toc-links').replaceChildren(...headings.map(h=>{const a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent.replace(/#$/,'');return a}));
  const n=chapters.indexOf(chapter);
  $('#page-nav').innerHTML=(n>0?`<a href="#${chapters[n-1].id}"><small>上一章</small>${escapeHTML(chapters[n-1].dataset.title)}</a>`:'<span></span>')+(n<chapters.length-1?`<a href="#${chapters[n+1].id}"><small>下一章</small>${escapeHTML(chapters[n+1].dataset.title)}</a>`:'');
  observer?.disconnect();
  observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)currentHeading(entry.target.id)},{rootMargin:'-90px 0px -65% 0px',threshold:0});
  chapter.querySelectorAll('h2,h3').forEach(h=>observer.observe(h));
 }
 closeMenu(!moveFocus);
 cancelAnimationFrame(navigationFrame);
 navigationFrame=requestAnimationFrame(()=>{
  if(moveFocus){
   const destination=target?.closest('.chapter') ? target : chapter;
   if(!destination.matches('a[href], button, input, [tabindex]')) destination.tabIndex=-1;
   destination.focus({preventScroll:true});
  }
  if(target&&target!==chapter)target.scrollIntoView({behavior:'instant',block:'start'});
  else scrollTo({top:0,behavior:'instant'});
  currentHeading(target?.id||'');
  scheduleProgress();
 });
}
$('#menu').addEventListener('click',()=>{const open=!document.body.classList.contains('menu-open');document.body.classList.toggle('menu-open',open);$('#drawer-close').hidden=!open;$('#menu').setAttribute('aria-expanded',String(open));syncDrawer();if(open)$('#sidebar a').focus()});
$('.skip').addEventListener('click',e=>{e.preventDefault();$('#reading').focus();scrollTo({top:0,behavior:'instant'})});
$('#drawer-close').addEventListener('click',()=>closeMenu());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open)closeMenu()});
function updateThemeControl(){
 const dark=document.documentElement.dataset.theme==='dark';
 $('#theme').setAttribute('aria-label',dark?'切换浅色模式':'切换深色模式');
 document.querySelector('meta[name="theme-color"]').content=dark?'#1b1b19':'#faf9f5';
}
updateThemeControl();
$('#theme').addEventListener('click',()=>{
 const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
 document.documentElement.dataset.theme=theme;
 remember('jlu-theme',theme);
 updateThemeControl();
});
$('#back-top').addEventListener('click',e=>{
 e.preventDefault();
 $('#reading').focus({preventScroll:true});
 scrollTo({top:0,behavior:reduceMotion.matches?'instant':'smooth'});
});
window.addEventListener('hashchange',()=>navigate(true));
window.addEventListener('scroll',scheduleProgress,{passive:true});
window.addEventListener('resize',scheduleProgress);
$('#reading').addEventListener('load',scheduleProgress,true);
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#"]');
 if(!link||!link.hash||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
 if(location.hash===link.hash&&link.id!=='back-top'&&!link.classList.contains('skip')){
  e.preventDefault();
  navigate(true);
 }
});
async function openSearch(){
 if(dialog.open)return;
 dialog.showModal();
 searchInput.focus();
 if(searchIndex){renderSearch();return}
 searchStatus.textContent='正在加载搜索内容…';
 if(!searchRequest){
  searchRequest=fetch('./search.json',{signal:AbortSignal.timeout(10000)})
   .then(res=>{if(!res.ok)throw new Error('fetch');return res.json()})
   .then(sections=>sections.map(section=>({...section,
    lowerTitle:section.title.toLowerCase(),lowerText:section.text.toLowerCase()
   }))).finally(()=>{searchRequest=null});
 }
 try{
  searchIndex=await searchRequest;
  if(dialog.open)renderSearch();
 }catch{
  if(dialog.open)searchStatus.textContent='搜索内容加载失败，请关闭后重试。';
 }
}
function renderSearch(){
 const q=searchInput.value.trim();
 const results=$('#search-results');
 results.replaceChildren();
 if(!searchIndex)return;
 if(!q){searchStatus.textContent='输入关键词，搜索全部章节。';return}
 const terms=[...new Set(q.toLowerCase().split(/\s+/))];
 const matches=[];
 for(const section of searchIndex){
  let titleScore=0;
  let position=Infinity;
  for(const term of terms){
   const inTitle=section.lowerTitle.includes(term);
   const at=section.lowerText.indexOf(term);
   if(!inTitle&&at<0)break;
   if(inTitle)titleScore++;
   if(at>=0)position=Math.min(position,at);
   if(term===terms.at(-1))matches.push({section,titleScore,position});
  }
 }
 matches.sort((a,b)=>b.titleScore-a.titleScore);
 searchStatus.textContent=matches.length>30
  ? `找到 ${matches.length} 个相关小节，显示前 30 个`
  : matches.length?`找到 ${matches.length} 个相关小节`:'没有找到相关内容，试试更短的关键词。';
 const fragment=document.createDocumentFragment();
 for(const {section,position} of matches.slice(0,30)){
  const a=document.createElement('a');
  a.className='search-result';
  a.href='#'+section.id;
  const strong=document.createElement('strong');
  strong.textContent=section.title;
  const p=document.createElement('p');
  const start=Number.isFinite(position)?Math.max(0,position-32):0;
  p.textContent=(start?'…':'')+section.text.slice(start,start+130)+(start+130<section.text.length?'…':'');
  a.append(strong,p);
  a.addEventListener('click',()=>dialog.close());
  fragment.append(a);
 }
 results.append(fragment);
}
$('#search-open').addEventListener('click',openSearch);$('#search-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
$('#search-input').addEventListener('input',renderSearch);$('#search-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){const first=$('.search-result');if(first){e.preventDefault();first.click()}}});
document.addEventListener('keydown',e=>{if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!dialog.open)openSearch()}});
navigate();
