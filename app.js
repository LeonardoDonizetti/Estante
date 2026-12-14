'use strict';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const okImg=s=>typeof s==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)?s:'';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let toastT;
function toast(m,ms=2600){const t=$('toast');t.textContent=m;t.classList.remove('hide');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.add('hide'),ms)}
function ask(title,text,yes='Remover'){return new Promise(r=>{$('dlgT').textContent=title;$('dlgP').textContent=text;$('dlgY').textContent=yes;$('dlg').classList.remove('hide');$('dlgN').focus();const done=v=>{$('dlg').classList.add('hide');$('dlgY').onclick=$('dlgN').onclick=null;r(v)};$('dlgY').onclick=()=>done(true);$('dlgN').onclick=()=>done(false)})}

if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';

/* ---------- banco local (IndexedDB): arquivos + dados dos livros ---------- */
const idb=(()=>{let p;
 const open=()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('estante',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files');r.result.createObjectStore('books',{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
 const tx=async(st,m,fn)=>{const d=await open();return new Promise((res,rej)=>{const t=d.transaction(st,m);const q=fn(t.objectStore(st));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})};
 return{
  file:k=>tx('files','readonly',s=>s.get(k)),
  putFile:(k,v)=>tx('files','readwrite',s=>s.put(v,k)),
  delFile:k=>tx('files','readwrite',s=>s.delete(k)),
  all:()=>tx('books','readonly',s=>s.getAll()),
  put:b=>tx('books','readwrite',s=>s.put(b)),
  del:k=>tx('books','readwrite',s=>s.delete(k)),
 }})();

const S={books:new Map()};
let night=false;try{night=localStorage.getItem('estante.night')==='1'}catch{}

function persist(b){b.updatedAt=Date.now();idb.put(b).catch(()=>toast('Não consegui salvar — o armazenamento pode estar cheio',4000))}

/* ---------- estante ---------- */
const pct=b=>b.pages?Math.round((b.page||1)/b.pages*100):0;
function cover(b){const i=okImg(b.cover);return i?`<img src="${i}" alt="">`:`<div class="ph">${esc(((b.title||'?').trim()[0]||'?').toUpperCase())}</div>`}
function renderLib(){
 const list=[...S.books.values()].sort((a,b)=>(b.lastRead||b.added||0)-(a.lastRead||a.added||0));
 $('count').textContent=list.length?`${list.length} ${list.length>1?'livros':'livro'}`:'';
 $('drop').classList.toggle('hide',list.length>0);
 $('grid').innerHTML=list.map(b=>`<button class="book" data-id="${esc(b.id)}"><div class="cv">${cover(b)}</div><h3>${esc(b.title)}</h3><div class="bar"><b style="width:${pct(b)}%"></b></div><small>${pct(b)}% · pág. ${b.page||1} de ${b.pages||'?'}${(b.notes||[]).length?` · ${b.notes.length} nota${b.notes.length>1?'s':''}`:''}</small></button>`).join('');
 const h=list.find(b=>b.lastRead);const hero=$('hero');
 if(h){hero.classList.remove('hide');hero.dataset.id=h.id;hero.innerHTML=`${cover(h)}<div><small>Continuar lendo</small><h2>${esc(h.title)}</h2><div class="bar"><b style="width:${pct(h)}%"></b></div><span>Página ${h.page||1} de ${h.pages} · ${pct(h)}% lido</span></div>`}
 else hero.classList.add('hide');
}
$('grid').onclick=e=>{const b=e.target.closest('.book');if(b)openBook(b.dataset.id)};
$('hero').onclick=()=>openBook($('hero').dataset.id);

/* ---------- adicionar PDFs ---------- */
const pick=()=>$('file').click();
$('addBtn').onclick=pick;$('addBtn2').onclick=pick;
$('file').onchange=async e=>{for(const f of e.target.files)await addFile(f);e.target.value=''};
const drop=$('drop');
['dragover','dragenter'].forEach(t=>document.addEventListener(t,e=>{e.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(t=>document.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('over')}));
document.addEventListener('drop',async e=>{for(const f of e.dataTransfer.files)if(/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name))await addFile(f)});

async function thumb(doc){const p=await doc.getPage(1);const v=p.getViewport({scale:1});const vp=p.getViewport({scale:240/v.width});const c=document.createElement('canvas');c.width=Math.floor(vp.width);c.height=Math.floor(vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvasContext:x,viewport:vp}).promise;return c.toDataURL('image/jpeg',.72)}

async function addFile(f){
 if(!window.pdfjsLib){toast('O leitor de PDF não carregou');return}
 toast(`Preparando “${f.name}”…`,60000);
 try{
  const buf=await f.arrayBuffer();
  const doc=await pdfjsLib.getDocument({data:new Uint8Array(buf.slice(0))}).promise;
  const id=uid();
  const b={id,title:f.name.replace(/\.pdf$/i,'').replace(/_+/g,' ').trim()||'Sem título',file:f.name,pages:doc.numPages,page:1,bookmarks:[],notes:[],cover:await thumb(doc).catch(()=>''),added:Date.now(),size:f.size};
  await idb.putFile(id,new Blob([buf],{type:'application/pdf'}));
  S.books.set(id,b);R.cache.set(id,doc);persist(b);renderLib();
  toast(`“${b.title}” adicionado`);
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
 }catch(e){console.error(e);toast(e&&e.name==='QuotaExceededError'?'Sem espaço no aparelho para esse PDF':'Não consegui abrir esse PDF',4000)}
}

/* ---------- leitor ---------- */
const R={book:null,doc:null,page:1,zoom:1,task:null,cache:new Map(),saveT:null};
const cv=$('cv'),stage=$('stage');
async function openBook(id){
 const b=S.books.get(id);if(!b)return;
 R.book=b;R.page=Math.min(Math.max(1,b.page||1),b.pages||1);R.zoom=1;
 $('reader').classList.remove('hide');$('reader').classList.toggle('night',night);document.body.style.overflow='hidden';
 $('rtitle').textContent=b.title;cv.classList.add('hide');msg('Abrindo…');
 history.pushState({r:1},'','#ler');
 try{
  let doc=R.cache.get(id);
  if(!doc){
   const blob=await idb.file(id);
   if(!blob)throw new Error('o arquivo deste livro não está mais neste aparelho');
   doc=await pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
   R.cache.set(id,doc);if(R.cache.size>3){const k=R.cache.keys().next().value;R.cache.get(k).destroy?.();R.cache.delete(k)}
  }
  if(R.book!==b)return;
  R.doc=doc;b.pages=doc.numPages;
  $('rng').max=doc.numPages;msg('');cv.classList.remove('hide');
  b.lastRead=Date.now();persist(b);go(R.page,true);
 }catch(e){console.error(e);msg('Não foi possível abrir: '+(e.message||e))}
}
function msg(t){$('rmsg').textContent=t;$('rmsg').classList.toggle('hide',!t)}
function closeReader(fromPop){
 if(!R.book)return;
 if(R.saveT){clearTimeout(R.saveT);R.saveT=null;persist(R.book)}
 $('reader').classList.add('hide');$('panel').classList.add('hide');document.body.style.overflow='';R.book=null;R.doc=null;renderLib();
 if(!fromPop&&location.hash==='#ler')history.back();
}
$('back').onclick=()=>closeReader();
addEventListener('popstate',()=>{if(R.book){if(!$('panel').classList.contains('hide')){$('panel').classList.add('hide');history.pushState({r:1},'','#ler')}else closeReader(true)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&R.saveT&&R.book){clearTimeout(R.saveT);R.saveT=null;persist(R.book)}});

function go(n,first){
 if(!R.doc)return;n=Math.min(Math.max(1,n|0),R.doc.numPages);
 const changed=n!==R.page;R.page=n;
 $('rng').value=n;$('pg').textContent=`${n} / ${R.doc.numPages}`;$('ppg').textContent=n;
 syncMark();renderPanel();draw();stage.scrollTo(0,0);
 if(changed&&!first){R.book.page=n;R.book.lastRead=Date.now();clearTimeout(R.saveT);R.saveT=setTimeout(()=>{R.saveT=null;if(R.book)persist(R.book)},700)}
}
async function draw(){
 const n=R.page,doc=R.doc;if(!doc)return;
 const p=await doc.getPage(n);if(n!==R.page||doc!==R.doc)return;
 const v1=p.getViewport({scale:1});
 const fit=Math.min((stage.clientWidth-16)/v1.width,innerWidth>900?(stage.clientHeight-24)/v1.height*1.4:9);
 const vp=p.getViewport({scale:fit*R.zoom});const dpr=Math.min(devicePixelRatio||1,2.5);
 if(R.task){try{R.task.cancel()}catch{}}
 const off=document.createElement('canvas');off.width=Math.floor(vp.width*dpr);off.height=Math.floor(vp.height*dpr);
 const task=p.render({canvasContext:off.getContext('2d'),viewport:vp,transform:dpr!==1?[dpr,0,0,dpr,0,0]:null});R.task=task;
 try{await task.promise}catch{return}
 if(n!==R.page)return;
 cv.width=off.width;cv.height=off.height;cv.style.width=Math.floor(vp.width)+'px';cv.style.height=Math.floor(vp.height)+'px';cv.getContext('2d').drawImage(off,0,0);
}
const ro=new ResizeObserver(()=>{if(R.doc)draw()});ro.observe(stage);
$('prev').onclick=()=>go(R.page-1);$('next').onclick=()=>go(R.page+1);
$('rng').oninput=e=>{$('pg').textContent=`${e.target.value} / ${R.doc?R.doc.numPages:''}`};
$('rng').onchange=e=>go(+e.target.value);
$('zi').onclick=()=>{R.zoom=Math.min(4,R.zoom*1.25);draw()};
$('zo').onclick=()=>{R.zoom=Math.max(.5,R.zoom/1.25);draw()};
document.addEventListener('keydown',e=>{
 if(!R.book||/INPUT|TEXTAREA/.test(document.activeElement.tagName)||!$('dlg').classList.contains('hide'))return;
 if(e.key==='ArrowRight'||e.key==='PageDown'){go(R.page+1);e.preventDefault()}
 else if(e.key==='ArrowLeft'||e.key==='PageUp'){go(R.page-1);e.preventDefault()}
 else if(e.key==='Escape'){$('panel').classList.contains('hide')?closeReader():$('panel').classList.add('hide')}
});
let tx0=null,ty0=0;
stage.addEventListener('touchstart',e=>{if(e.touches.length===1){tx0=e.touches[0].clientX;ty0=e.touches[0].clientY}else tx0=null},{passive:true});
stage.addEventListener('touchend',e=>{if(tx0===null||R.zoom>1.01||(window.visualViewport&&visualViewport.scale>1.05))return;const t=e.changedTouches[0],dx=t.clientX-tx0,dy=t.clientY-ty0;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)go(R.page+(dx<0?1:-1));tx0=null});

/* ---------- marcadores ---------- */
const marked=()=>(R.book.bookmarks||[]).some(m=>m.page===R.page);
function syncMark(){const on=R.book&&marked();$('bm').classList.toggle('on',on);$('bm').setAttribute('aria-label',on?'Remover marcador':'Marcar esta página');$('bm2').textContent=on?`Remover marcador da pág. ${R.page}`:`Marcar a pág. ${R.page}`}
function toggleMark(){
 const b=R.book;b.bookmarks=b.bookmarks||[];
 if(marked()){b.bookmarks=b.bookmarks.filter(m=>m.page!==R.page);toast('Marcador removido')}
 else{b.bookmarks.push({page:R.page,at:Date.now()});b.bookmarks.sort((a,c)=>a.page-c.page);toast(`Página ${R.page} marcada`)}
 persist(b);syncMark();renderPanel();
}
$('bm').onclick=toggleMark;$('bm2').onclick=toggleMark;

/* ---------- painel ---------- */
let tab='notes',editing=null;
$('pnl').onclick=()=>{$('panel').classList.remove('hide');renderPanel()};
$('pclose').onclick=()=>$('panel').classList.add('hide');
document.querySelector('.tabs').onclick=e=>{const t=e.target.closest('[data-t]');if(!t)return;tab=t.dataset.t;document.querySelectorAll('.tabs button').forEach(x=>x.setAttribute('aria-selected',x===t));['notes','marks','opts'].forEach(k=>$('t-'+k).classList.toggle('hide',k!==tab));renderPanel()};
const dt=t=>new Date(t).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'});
function renderPanel(){
 const b=R.book;if(!b||$('panel').classList.contains('hide'))return;
 $('nhint').textContent=editing?'Editando nota':`Vai para a página ${R.page}`;
 $('ncancel').classList.toggle('hide',!editing);
 const ns=[...(b.notes||[])].sort((a,c)=>a.page-c.page||a.at-c.at);
 $('nlist').innerHTML=ns.length?ns.map(n=>`<li><div class="row" style="margin:0"><span><button class="pgb" data-go="${n.page}">pág. ${n.page}</button><small>${dt(n.at)}</small></span><span class="acts"><button data-ed="${esc(n.id)}">Editar</button><button data-rm="${esc(n.id)}">Apagar</button></span></div><p>${esc(n.text)}</p></li>`).join(''):'<li class="empty" style="border:0;background:none;padding:0">Nenhuma anotação ainda.</li>';
 const ms=b.bookmarks||[];
 $('mlist').innerHTML=ms.length?ms.map(m=>`<li class="row" style="margin:0"><span><button class="pgb" data-go="${m.page}">pág. ${m.page}</button><small>marcada em ${dt(m.at)}</small></span><span class="acts"><button data-um="${m.page}">Remover</button></span></li>`).join(''):'<li class="empty" style="border:0;background:none;padding:0">Toque na fita lá em cima para marcar uma página.</li>';
 $('night').checked=night;
 if(document.activeElement!==$('ren'))$('ren').value=b.title;
 $('where').textContent=`Arquivo: ${b.file||b.title} · ${b.size?(b.size/1048576).toFixed(1)+' MB':''}. Tudo fica salvo neste aparelho.`;
}
$('panel').addEventListener('click',e=>{
 const b=R.book;if(!b)return;const t=e.target;
 if(t.dataset.go){go(+t.dataset.go);if(innerWidth<700)$('panel').classList.add('hide')}
 else if(t.dataset.rm){ask('Apagar anotação?','Essa nota será removida.','Apagar').then(ok=>{if(!ok)return;b.notes=b.notes.filter(n=>n.id!==t.dataset.rm);persist(b);renderPanel()})}
 else if(t.dataset.ed){const n=b.notes.find(n=>n.id===t.dataset.ed);if(n){editing=n.id;$('ntxt').value=n.text;$('ntxt').focus();renderPanel()}}
 else if(t.dataset.um){b.bookmarks=b.bookmarks.filter(m=>m.page!==+t.dataset.um);persist(b);syncMark();renderPanel()}
});
$('nsave').onclick=()=>{
 const b=R.book,txt=$('ntxt').value.trim();if(!b||!txt)return;b.notes=b.notes||[];
 if(editing){const n=b.notes.find(n=>n.id===editing);if(n){n.text=txt;n.edited=Date.now()}editing=null}
 else b.notes.push({id:uid(),page:R.page,text:txt,at:Date.now()});
 $('ntxt').value='';persist(b);renderPanel();toast('Nota salva');
};
$('ncancel').onclick=()=>{editing=null;$('ntxt').value='';renderPanel()};
$('night').onchange=e=>{night=e.target.checked;$('reader').classList.toggle('night',night);try{localStorage.setItem('estante.night',night?'1':'0')}catch{}};
$('ren').onchange=e=>{const v=e.target.value.trim();if(!v||!R.book)return;R.book.title=v;$('rtitle').textContent=v;persist(R.book)};
$('del').onclick=async()=>{
 const b=R.book;if(!b||!await ask('Remover este livro?',`“${b.title}” sai da estante, com suas notas e marcadores.`))return;
 closeReader();S.books.delete(b.id);R.cache.delete(b.id);
 try{await idb.del(b.id);await idb.delFile(b.id)}catch{toast('Não consegui remover tudo agora')}
 renderLib();toast('Livro removido');
};

/* ---------- backup (notas, marcadores, progresso — sem os PDFs) ---------- */
$('exp').onclick=()=>{
 const data={app:'estante',v:1,at:new Date().toISOString(),books:[...S.books.values()].map(({cover,...b})=>b)};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));
 const d=new Date();a.download=`estante-backup-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.json`;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('imp').onclick=()=>$('impf').click();
$('impf').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const data=JSON.parse(await f.text());if(data.app!=='estante'||!Array.isArray(data.books))throw 0;
  let n=0;
  for(const inc of data.books){
   const cur=[...S.books.values()].find(b=>b.id===inc.id||(b.file&&b.file===inc.file&&b.pages===inc.pages));
   if(!cur)continue;
   cur.page=Math.max(1,Math.min(cur.pages,+inc.page||1));
   const ids=new Set((cur.notes||[]).map(x=>x.id));cur.notes=[...(cur.notes||[]),...(inc.notes||[]).filter(x=>x&&!ids.has(x.id))];
   const pgs=new Set((cur.bookmarks||[]).map(x=>x.page));cur.bookmarks=[...(cur.bookmarks||[]),...(inc.bookmarks||[]).filter(x=>x&&!pgs.has(x.page))].sort((a,c)=>a.page-c.page);
   if(inc.title)cur.title=String(inc.title);
   persist(cur);n++;
  }
  renderPanel();renderLib();toast(n?`Backup aplicado em ${n} livro${n>1?'s':''}`:'Nenhum livro do backup está nesta estante. Adicione os PDFs primeiro.',4000);
 }catch{toast('Esse arquivo não é um backup da Estante',3500)}
};

/* ---------- instalar ---------- */
let deferred=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('inst').classList.remove('hide')});
$('inst').onclick=async()=>{if(!deferred)return;deferred.prompt();await deferred.userChoice.catch(()=>{});deferred=null;$('inst').classList.add('hide')};
addEventListener('appinstalled',()=>$('inst').classList.add('hide'));
if('serviceWorker' in navigator&&location.protocol!=='file:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));

/* ---------- início ---------- */
idb.all().then(list=>{for(const b of list)S.books.set(b.id,b);renderLib()}).catch(()=>{renderLib();toast('Este navegador não deixa salvar livros (modo anônimo?)',5000)});
if(!window.pdfjsLib)toast('Não consegui carregar o leitor de PDF.',5000);
}
