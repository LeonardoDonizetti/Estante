'use strict';
{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const okImg=s=>typeof s==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)?s:'';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const dayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fmtDur=ms=>{const m=Math.round(ms/60000);if(m<1)return'menos de 1 min';if(m<60)return m+' min';const h=Math.floor(m/60),r=m%60;return h+' h'+(r?' '+r+' min':'')};
let toastT;
function toast(m,ms=2600){const t=$('toast');t.textContent=m;t.classList.remove('hide');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.add('hide'),ms)}
// diálogo: confirmar ou pedir um valor
function ask(title,text,{yes='OK',danger=false,input=null,textarea=null}={}){return new Promise(r=>{
 const TA=$('dlgTA');TA.classList.toggle('hide',textarea===null);if(textarea!==null)TA.value=textarea;
 $('dlgT').textContent=title;$('dlgP').textContent=text||'';$('dlgY').textContent=yes;
 $('dlgY').style.background=danger?'#c2253c':'';$('dlgY').style.color=danger?'#fff':'';
 const I=$('dlgI');I.classList.toggle('hide',input===null);if(input!==null)I.value=input;
 $('dlg').classList.remove('hide');(textarea!==null?TA:input!==null?I:$('dlgN')).focus();if(input!==null)I.select();
 const done=v=>{$('dlg').classList.add('hide');$('dlgF').onsubmit=$('dlgN').onclick=null;r(v)};
 $('dlgF').onsubmit=e=>{e.preventDefault();done(textarea!==null?TA.value:input!==null?I.value:true)};$('dlgN').onclick=()=>done(input!==null||textarea!==null?null:false);
})}

if(window.pdfjsLib)pdfjsLib.GlobalWorkerOptions.workerSrc='lib/pdf.worker.min.js';
// fontes e mapas de caracteres: sem eles, alguns PDFs mostram páginas sem texto
const DOCOPT={cMapUrl:'lib/cmaps/',cMapPacked:true,standardFontDataUrl:'lib/standard_fonts/',useSystemFonts:true};

/* ---------- banco local ---------- */
const idb=(()=>{let p;
 const open=()=>p||(p=new Promise((res,rej)=>{const r=indexedDB.open('estante',1);r.onupgradeneeded=()=>{r.result.createObjectStore('files');r.result.createObjectStore('books',{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}));
 const tx=async(st,m,fn)=>{const d=await open();return new Promise((res,rej)=>{const t=d.transaction(st,m);const q=fn(t.objectStore(st));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})};
 return{file:k=>tx('files','readonly',s=>s.get(k)),putFile:(k,v)=>tx('files','readwrite',s=>s.put(v,k)),delFile:k=>tx('files','readwrite',s=>s.delete(k)),
  all:()=>tx('books','readonly',s=>s.getAll()),put:b=>tx('books','readwrite',s=>s.put(b)),del:k=>tx('books','readwrite',s=>s.delete(k))}})();

const S={books:new Map(),filter:'todos',q:'',sort:'recent'};
const P=Object.assign({mode:'page',theme:'claro',tap:true,awake:true,rate:1,sort:'recent',engine:'piper',voiceURI:''},(()=>{try{return JSON.parse(localStorage.getItem('estante.prefs')||'{}')}catch{return{}}})());
try{if(localStorage.getItem('estante.night')==='1'&&!localStorage.getItem('estante.prefs'))P.theme='noite'}catch{}
const savePrefs=()=>{try{localStorage.setItem('estante.prefs',JSON.stringify(P))}catch{}};
S.sort=P.sort;
const ST=Object.assign({days:{},goal:20},(()=>{try{return JSON.parse(localStorage.getItem('estante.stats')||'{}')}catch{return{}}})());
const saveStats=()=>{try{localStorage.setItem('estante.stats',JSON.stringify(ST))}catch{}};

function persist(b){b.updatedAt=Date.now();idb.put(b).catch(()=>toast('Não consegui salvar — o armazenamento pode estar cheio',4000))}

/* ---------- estatísticas ---------- */
function streak(){let n=0;const d=new Date();if(!((ST.days[dayKey(d)]||0)>=60000))d.setDate(d.getDate()-1);
 while((ST.days[dayKey(d)]||0)>=60000){n++;d.setDate(d.getDate()-1)}return n}
function renderStats(){
 const any=Object.keys(ST.days).length>0||S.books.size>0;$('stats').classList.toggle('hide',!any);if(!any)return;
 const today=Math.floor((ST.days[dayKey()]||0)/60000);
 $('todayMin').textContent=today;$('goalTxt').textContent=`de ${ST.goal} min hoje${today>=ST.goal?' · meta batida':''}`;
 $('goalBar').style.width=Math.min(100,today/ST.goal*100)+'%';
 $('streak').textContent=streak();
 const tot=Object.values(ST.days).reduce((a,b)=>a+b,0);$('totalH').textContent=tot<3600000?Math.round(tot/60000)+' min':(tot/3600000).toFixed(1).replace('.',',')+' h';
 $('doneN').textContent=[...S.books.values()].filter(b=>b.status==='lido').length;
 const days=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return{k:dayKey(d),l:d.toLocaleDateString('pt-BR',{weekday:'narrow'}),m:Math.round((ST.days[dayKey(d)]||0)/60000)}});
 const mx=Math.max(ST.goal,...days.map(d=>d.m));
 $('week').innerHTML=days.map((d,i)=>`<div class="${i===6?'tod':''}" title="${d.m} min"><span>${d.m||''}</span><i style="height:${Math.max(2,d.m/mx*78)}%"></i>${d.l}</div>`).join('');
}
$('goalBtn').onclick=async()=>{const v=await ask('Meta diária','Quantos minutos por dia você quer ler?',{input:String(ST.goal)});const n=parseInt(v);if(n>0&&n<=600){ST.goal=n;saveStats();renderStats()}};

/* ---------- estante ---------- */
const pct=b=>b.pages?Math.round((b.page||1)/b.pages*100):0;
const STATUS={quero:'Quero ler',lendo:'Lendo',lido:'Lido'};
function cover(b){const i=okImg(b.cover);return i?`<img src="${i}" alt="">`:`<div class="ph">${esc(((b.title||'?').trim()[0]||'?').toUpperCase())}</div>`}
function renderLib(){
 const all=[...S.books.values()];
 $('count').textContent=all.length?`${all.length} ${all.length>1?'livros':'livro'}`:'';
 $('drop').classList.toggle('hide',all.length>0);$('libctl').classList.toggle('hide',all.length<2);
 const cnt={todos:all.length,lendo:0,quero:0,lido:0};all.forEach(b=>cnt[b.status||'quero']++);
 $('chips').innerHTML=[['todos','Todos'],['lendo','Lendo'],['quero','Quero ler'],['lido','Lidos']].map(([k,l])=>`<button data-f="${k}" aria-pressed="${S.filter===k}">${l} · ${cnt[k]}</button>`).join('');
 const q=norm(S.q.trim());
 let list=all.filter(b=>(S.filter==='todos'||(b.status||'quero')===S.filter)&&(!q||norm(b.title).includes(q)));
 const by={recent:(a,b)=>(b.lastRead||b.added||0)-(a.lastRead||a.added||0),added:(a,b)=>(b.added||0)-(a.added||0),title:(a,b)=>a.title.localeCompare(b.title,'pt-BR'),progress:(a,b)=>pct(b)-pct(a)};
 list.sort(by[S.sort]||by.recent);
 $('none').classList.toggle('hide',!(all.length&&!list.length));
 $('grid').innerHTML=list.map(b=>`<button class="book" data-id="${esc(b.id)}"><div class="cv">${cover(b)}${b.status==='lido'?'<span class="tag">Lido</span>':''}</div><h3>${esc(b.title)}</h3><div class="bar"><b style="width:${pct(b)}%"></b></div><small>${pct(b)}% · pág. ${b.page||1} de ${b.pages||'?'}${(b.notes||[]).length?` · ${b.notes.length} nota${b.notes.length>1?'s':''}`:''}</small></button>`).join('');
 const h=all.filter(b=>b.lastRead&&b.status!=='lido').sort(by.recent)[0];const hero=$('hero');
 if(h){hero.classList.remove('hide');hero.dataset.id=h.id;hero.innerHTML=`${cover(h)}<div><small>Continuar lendo</small><h2>${esc(h.title)}</h2><div class="bar"><b style="width:${pct(h)}%"></b></div><span>Página ${h.page||1} de ${h.pages} · ${pct(h)}% lido${eta(h)?' · faltam ~'+eta(h):''}</span></div>`}
 else hero.classList.add('hide');
 renderStats();
}
$('grid').onclick=e=>{const b=e.target.closest('.book');if(b)openBook(b.dataset.id)};
$('hero').onclick=()=>openBook($('hero').dataset.id);
$('chips').onclick=e=>{const c=e.target.closest('[data-f]');if(c){S.filter=c.dataset.f;renderLib()}};
$('q').oninput=e=>{S.q=e.target.value;renderLib()};
$('sort').value=S.sort;$('sort').onchange=e=>{S.sort=P.sort=e.target.value;savePrefs();renderLib()};

/* ---------- adicionar ---------- */
const pick=()=>$('file').click();
$('addBtn').onclick=pick;$('addBtn2').onclick=pick;
$('file').onchange=async e=>{for(const f of e.target.files)await addFile(f);e.target.value=''};
document.addEventListener('dragover',e=>e.preventDefault());
document.addEventListener('drop',async e=>{e.preventDefault();for(const f of e.dataTransfer.files)if(/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name))await addFile(f)});
async function thumb(doc){const p=await doc.getPage(1);const v=p.getViewport({scale:1});const vp=p.getViewport({scale:240/v.width});const c=document.createElement('canvas');c.width=Math.floor(vp.width);c.height=Math.floor(vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await p.render({canvasContext:x,viewport:vp}).promise;return c.toDataURL('image/jpeg',.72)}
async function addFile(f){
 if(!window.pdfjsLib){toast('O leitor de PDF não carregou');return}
 const mb=(f.size/1048576).toFixed(0);
 toast(`Salvando “${f.name}”${f.size>20e6?` (${mb} MB)`:''}…`,120000);
 const id=uid();let saved=false;
 try{
  // 1) guarda o arquivo primeiro, direto do disco, sem copiar para a memória
  await idb.putFile(id,f);
  const back=await idb.file(id);
  if(!back||back.size!==f.size)throw Object.assign(new Error('verificação'),{name:'VerifyError'});
  saved=true;
  // 2) depois lê o livro (páginas e capa); se isso falhar, o arquivo continua salvo
  const b={id,title:f.name.replace(/\.pdf$/i,'').replace(/_+/g,' ').trim()||'Sem título',file:f.name,pages:0,page:1,bookmarks:[],notes:[],status:'quero',readMs:0,turns:0,cover:'',added:Date.now(),size:f.size};
  try{
   const doc=await pdfjsLib.getDocument({data:new Uint8Array(await back.arrayBuffer()),...DOCOPT}).promise;
   b.pages=doc.numPages;b.cover=await thumb(doc).catch(()=>'');R.cache.set(id,doc);
  }catch(e){console.error(e);await idb.delFile(id).catch(()=>{});toast('Esse arquivo não parece ser um PDF válido (ou está protegido por senha).',5000);return}
  b.updatedAt=Date.now();await idb.put(b);
  S.books.set(id,b);renderLib();toast(`“${b.title}” salvo na estante`);
  askPersist();
 }catch(e){
  console.error(e);if(saved)await idb.delFile(id).catch(()=>{});
  const full=e&&(e.name==='QuotaExceededError'||/quota/i.test(e.message||''));
  toast(full?'Sem espaço no aparelho para esse PDF. Libere espaço e tente de novo.':e&&e.name==='NotReadableError'?'O celular não deixou ler esse arquivo. Se ele está no Drive, baixe para o aparelho antes.':'Não consegui salvar esse PDF ('+(e&&e.name||'erro')+').',6000);
 }
}
// pede ao navegador para não apagar os livros quando faltar espaço
async function askPersist(){try{if(navigator.storage&&navigator.storage.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist()}catch{}updStorage();checkProtect()}
async function checkProtect(){
 let p=true;try{if(navigator.storage&&navigator.storage.persisted)p=await navigator.storage.persisted()}catch{}
 $('protect').classList.toggle('hide',p||S.books.size===0);return p;
}
$('protBtn').onclick=async()=>{
 let ok=false;try{ok=await navigator.storage.persist()}catch{}
 if(ok){toast('Pronto! Seus livros estão protegidos.',3500)}
 else ask('O Android não liberou a proteção','Isso costuma acontecer quando o app foi adicionado como atalho, e não instalado. Abra o site no Chrome, toque em ⋮ → “Instalar app” (não “Adicionar à tela inicial”) e tente de novo. Enquanto isso, faça backup das notas.',{yes:'Entendi'});
 checkProtect();updStorage();
};
$('protExp').onclick=()=>$('exp').click();
async function updStorage(){
 const el=$('storeInfo');if(!el||!navigator.storage||!navigator.storage.estimate)return;
 try{const e=await navigator.storage.estimate(),p=await navigator.storage.persisted();
  el.textContent=`Usando ${(e.usage/1048576).toFixed(0)} MB neste aparelho · ${S.books.size} livro${S.books.size===1?'':'s'} · ${p?'protegido contra limpeza automática':'NÃO protegido: o Android pode apagar se faltar espaço. Instale o app para proteger.'}`}catch{}
}
// abrir PDF pelo "Abrir com" (PC) quando instalado
if('launchQueue' in window)launchQueue.setConsumer(async p=>{for(const h of p.files||[]){const f=await h.getFile();await addFile(f)}});

/* ---------- leitor ---------- */
const R={book:null,doc:null,page:1,zoom:1,task:null,cache:new Map(),saveT:null,toc:null,text:new Map(),lastAct:0,ratio:1.41,wake:null,dirty:0};
const cv=$('cv'),stage=$('stage'),list=$('list');
const N=()=>R.doc?R.doc.numPages:0;
const pace=b=>(b.turns||0)>=3?Math.min(600000,Math.max(8000,(b.readMs||0)/b.turns)):0;
function eta(b,toPage){const p=pace(b);if(!p)return'';const left=(toPage||b.pages)-(b.page||1);return left>0?fmtDur(left*p):''}
async function openBook(id,atPage){
 const b=S.books.get(id);if(!b)return;
 R.book=b;R.page=Math.max(1,atPage||b.page||1);R.zoom=1;R.toc=null;R.text=new Map();R.lastAct=Date.now();
 applyTheme();$('reader').classList.remove('hide','full');document.body.style.overflow='hidden';
 $('rtitle').textContent=b.title;$('pw').classList.add('hide');TC.clear();list.classList.add('hide');msg('Abrindo…');
 history.pushState({r:1},'','#ler');
 try{
  let doc=R.cache.get(id);
  if(!doc){const blob=await idb.file(id);if(!blob)throw new Error('o arquivo deste livro não está mais neste aparelho');
   doc=await pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),...DOCOPT}).promise;
   R.cache.set(id,doc);if(R.cache.size>3){const k=R.cache.keys().next().value;if(k!==id){R.cache.get(k).destroy?.();R.cache.delete(k)}}}
  if(R.book!==b)return;
  R.doc=doc;b.pages=doc.numPages;R.page=Math.min(R.page,doc.numPages);
  const p1=await doc.getPage(1);const v=p1.getViewport({scale:1});R.ratio=v.height/v.width;
  $('rng').max=doc.numPages;msg('');
  if(!b.status||b.status==='quero')b.status='lendo';
  b.lastRead=Date.now();persist(b);setupView();go(R.page,{first:true});wake(true);
  loadToc();
 }catch(e){console.error(e);msg('Não foi possível abrir: '+(e.message||e))}
}
function msg(t){$('rmsg').textContent=t;$('rmsg').classList.toggle('hide',!t)}
function flush(){if(!R.book)return;clearTimeout(R.saveT);R.saveT=null;persist(R.book);saveStats()}
function closeReader(fromPop){
 if(!R.book)return;hideBar();setPen(false);stopTTS();flush();wake(false);
 $('reader').classList.add('hide');$('panel').classList.add('hide');document.body.style.overflow='';R.book=null;R.doc=null;list.innerHTML='';renderLib();
 if(!fromPop&&location.hash==='#ler')history.back();
}
$('back').onclick=()=>closeReader();
addEventListener('popstate',()=>{
 if(!$('nb').classList.contains('hide')&&!R.book){$('nb').classList.add('hide');return}
 if(R.book){if(!$('panel').classList.contains('hide')){$('panel').classList.add('hide');history.pushState({r:1},'','#ler')}else closeReader(true)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){flush()}else if(R.book){wake(true);R.lastAct=Date.now()}});

/* tempo de leitura: conta enquanto o livro está aberto e você interage */
['pointerdown','keydown','wheel','touchstart'].forEach(t=>addEventListener(t,()=>{R.lastAct=Date.now()},{passive:true}));
setInterval(()=>{
 if(!R.book||!R.doc||document.hidden||Date.now()-R.lastAct>120000||!$('dlg').classList.contains('hide'))return;
 R.book.readMs=(R.book.readMs||0)+10000;const k=dayKey();ST.days[k]=(ST.days[k]||0)+10000;
 if(++R.dirty>=3){R.dirty=0;persist(R.book);saveStats()}
 updEta();
},10000);

async function wake(on){try{if(on&&P.awake&&'wakeLock' in navigator&&!document.hidden){if(!R.wake){R.wake=await navigator.wakeLock.request('screen');R.wake.addEventListener('release',()=>{R.wake=null})}}else if(R.wake){await R.wake.release();R.wake=null}}catch{}}

function setupView(){
 if(!R.doc)return;
 if(P.mode==='scroll'){$('pw').classList.add('hide');list.classList.remove('hide');buildList()}
 else{list.classList.add('hide');list.innerHTML='';$('pw').classList.remove('hide');draw()}
}
function setPageUI(){
 const n=R.page;$('rng').value=n;$('pg').textContent=`${n} / ${N()}`;$('ppg').textContent=n;
 syncMark();updEta();if(!$('panel').classList.contains('hide'))renderPanel();
}
function updEta(){
 const b=R.book;if(!b||!R.doc)return;const parts=[];
 const nc=R.toc&&R.toc.find(t=>t.p&&t.p>R.page);
 if(pace(b)){if(nc){const e=eta(b,nc.p);if(e)parts.push(`~${e} até o próximo capítulo`)}const e=eta(b);if(e)parts.push(`~${e} para terminar`)}
 else parts.push(`${pct(b)}% lido`);
 $('eta').textContent=parts.join(' · ');
}
function onPageChanged(n,prev){
 const b=R.book;b.page=n;b.lastRead=Date.now();
 if(n===prev+1)b.turns=(b.turns||0)+1;
 if(n===N()&&b.status!=='lido'){b.status='lido';toast('Você chegou ao fim do livro! Marcado como lido.',3500)}
 clearTimeout(R.saveT);R.saveT=setTimeout(()=>{R.saveT=null;if(R.book)persist(R.book)},700);
}
function go(n,{first=false,fromTTS=false}={}){
 if(!R.doc)return;n=Math.min(Math.max(1,n|0),N());
 const prev=R.page;R.page=n;setPageUI();
 if(P.mode==='scroll'){const el=list.children[n-1];if(el){R.lockScroll=true;stage.scrollTop=el.offsetTop-12;requestAnimationFrame(()=>{R.lockScroll=false;pump()})}}
 else{draw();stage.scrollTo(0,0)}
 if(n!==prev&&!first)onPageChanged(n,prev);
 if(T.on&&!fromTTS&&!first)restartTTS()
}
function fitScale(v1){return Math.min((stage.clientWidth-16)/v1.width,innerWidth>900?(stage.clientHeight-24)/v1.height*1.4:9)}
// limita o tamanho do canvas: canvas gigante (zoom alto, tela de alta densidade) fica em branco no celular
const MAXPX=10e6;
function dprFor(w,h,max){let d=Math.min(devicePixelRatio||1,max);if(w*h*d*d>MAXPX)d=Math.sqrt(MAXPX/(w*h));return Math.max(.5,d)}
async function draw(){
 const n=R.page,doc=R.doc;if(!doc||P.mode!=='page')return;
 let p;try{p=await doc.getPage(n)}catch(e){console.error(e);return pageErr(n)}
 if(n!==R.page||doc!==R.doc)return;
 const v1=p.getViewport({scale:1});const vp=p.getViewport({scale:fitScale(v1)*R.zoom});const dpr=dprFor(vp.width,vp.height,2.5);
 if(R.task){try{R.task.cancel()}catch{}}
 const off=document.createElement('canvas');off.width=Math.floor(vp.width*dpr);off.height=Math.floor(vp.height*dpr);
 const task=p.render({canvasContext:off.getContext('2d'),viewport:vp,transform:dpr!==1?[dpr,0,0,dpr,0,0]:null});R.task=task;
 try{await task.promise}catch(e){if(e&&e.name==='RenderingCancelledException')return;console.error(e);if(n===R.page)pageErr(n);return}
 if(n!==R.page||P.mode!=='page')return;
 cv.width=off.width;cv.height=off.height;cv.style.width=Math.floor(vp.width)+'px';cv.style.height=Math.floor(vp.height)+'px';cv.getContext('2d').drawImage(off,0,0);
 drawHL($('pw'),n);textLayer($('pw'),p,vp,n);
 off.width=off.height=0;
}
function pageErr(n){toast(`Não consegui desenhar a página ${n}. Tente diminuir o zoom.`,3500)}

/* modo rolagem contínua: desenha só as páginas perto da tela, uma de cada vez */
const RS={busy:false,gen:0};
function colW(){return Math.floor(Math.min(stage.clientWidth-16,900)*R.zoom)}
function buildList(){
 const w=colW();R.colW=w;RS.gen++;
 list.innerHTML=Array.from({length:N()},(_,i)=>`<div class="pgc pgw" data-n="${i+1}" style="width:${w}px;height:${Math.round(w*R.ratio)}px"></div>`).join('');
 const el=list.children[R.page-1];if(el){R.lockScroll=true;stage.scrollTop=el.offsetTop-12;requestAnimationFrame(()=>{R.lockScroll=false;pump()})}
}
function visRange(){
 const ch=list.children;if(!ch.length)return[1,0];
 const top=stage.scrollTop,bot=top+stage.clientHeight;let lo=0,hi=ch.length-1;
 while(lo<hi){const m=(lo+hi+1)>>1;if(ch[m].offsetTop<=top)lo=m;else hi=m-1}
 let last=lo;while(last+1<ch.length&&ch[last+1].offsetTop<bot)last++;
 return[lo+1,last+1];
}
// fila: primeiro as páginas visíveis, depois 2 antes/depois; libera as distantes
async function pump(){
 if(RS.busy||P.mode!=='scroll'||!R.doc)return;
 const ch=list.children,[a,b]=visRange();
 for(const el of ch){const n=+el.dataset.n;if(el.dataset.r==='1'&&(n<a-5||n>b+5)){el.replaceChildren();el.dataset.r=''}}
 const want=[];for(let n=a;n<=b;n++)want.push(n);for(let k=1;k<=2;k++){want.push(b+k,a-k)}
 const next=want.find(n=>n>=1&&n<=ch.length&&ch[n-1].dataset.r!=='1'&&!(+ch[n-1].dataset.fail>=3));
 if(!next)return;
 RS.busy=true;const ok=await renderPgc(ch[next-1]);RS.busy=false;
 if(ok===false&&ch[next-1])ch[next-1].dataset.fail=(+ch[next-1].dataset.fail||0)+1;
 setTimeout(pump,ok===false?400:0);
}
async function renderPgc(el){
 const n=+el.dataset.n,doc=R.doc,gen=RS.gen;
 try{
  const p=await doc.getPage(n);if(doc!==R.doc||gen!==RS.gen)return;
  const v1=p.getViewport({scale:1});const vp=p.getViewport({scale:R.colW/v1.width});const dpr=dprFor(vp.width,vp.height,2);
  const c=document.createElement('canvas');c.width=Math.floor(vp.width*dpr);c.height=Math.floor(vp.height*dpr);
  await p.render({canvasContext:c.getContext('2d'),viewport:vp,transform:dpr!==1?[dpr,0,0,dpr,0,0]:null}).promise;
  if(doc!==R.doc||gen!==RS.gen||!el.isConnected)return;
  const h=Math.round(vp.height),old=el.offsetHeight;
  el.style.height=h+'px';const hl=document.createElement('div');hl.className='hl';const tl=document.createElement('div');tl.className='textLayer';
  el.replaceChildren(c,hl,tl);el.dataset.r='1';el.dataset.fail='';drawHL(el,n);textLayer(el,p,vp,n);
  if(h!==old&&el.offsetTop<stage.scrollTop)stage.scrollTop+=h-old; // mantém a posição se a página acima mudou de altura
  return true;
 }catch(e){console.error('página',n,e);return false}
}
let raf=0;
stage.addEventListener('scroll',()=>{if(P.mode!=='scroll'||raf)return;raf=requestAnimationFrame(()=>{raf=0;if(!R.doc)return;pump();if(R.lockScroll)return;
 const ch=list.children,y=stage.scrollTop+stage.clientHeight*.35;let lo=0,hi=ch.length-1;
 while(lo<hi){const m=(lo+hi+1)>>1;if(ch[m].offsetTop<=y)lo=m;else hi=m-1}
 const n=lo+1;if(n!==R.page){const prev=R.page;R.page=n;setPageUI();onPageChanged(n,prev)}})},{passive:true});
let lastW=0;
const ro=new ResizeObserver(()=>{if(!R.doc)return;const w=stage.clientWidth;if(w===lastW)return;lastW=w;if(P.mode==='scroll')buildList();else draw()});ro.observe(stage);

$('prev').onclick=()=>go(R.page-1);$('next').onclick=()=>go(R.page+1);
$('rng').oninput=e=>{$('pg').textContent=`${e.target.value} / ${N()}`};
$('rng').onchange=e=>go(+e.target.value);
$('pg').onclick=async()=>{const v=await ask('Ir para a página',`De 1 a ${N()}`,{input:String(R.page),yes:'Ir'});const n=parseInt(v);if(n)go(n)};
function zoom(z){R.zoom=z;if(P.mode==='scroll')buildList();else draw()}
$('zi').onclick=()=>zoom(Math.min(4,R.zoom*1.25));$('zo').onclick=()=>zoom(Math.max(.5,R.zoom/1.25));$('zr').onclick=()=>zoom(1);
document.addEventListener('keydown',e=>{
 if(!R.book||/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)||!$('dlg').classList.contains('hide'))return;
 if(e.key==='ArrowRight'||e.key==='PageDown'){go(R.page+1);e.preventDefault()}
 else if(e.key==='ArrowLeft'||e.key==='PageUp'){go(R.page-1);e.preventDefault()}
 else if(e.key==='Escape'){$('panel').classList.contains('hide')?closeReader():$('panel').classList.add('hide')}
});
/* gestos: deslizar, tocar nas bordas, tocar no meio = tela cheia */
let tx0=null,ty0=0,tt0=0,swiped=false;
stage.addEventListener('touchstart',e=>{swiped=false;if(e.touches.length===1){tx0=e.touches[0].clientX;ty0=e.touches[0].clientY;tt0=Date.now()}else tx0=null},{passive:true});
stage.addEventListener('touchend',e=>{if(hasSel()||PEN.on)return;if(tx0===null||P.mode!=='page'||R.zoom>1.01||(window.visualViewport&&visualViewport.scale>1.05))return;const t=e.changedTouches[0],dx=t.clientX-tx0,dy=t.clientY-ty0;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5){swiped=true;go(R.page+(dx<0?1:-1))}tx0=null});
stage.addEventListener('click',e=>{
 if(PEN.on||swiped||!R.doc||hasSel()||!$('selbar').classList.contains('hide')&&SEL)return;
 const h=hitHL(e);if(h){EDIT=h;SEL=null;showBar();return}
 if(!$('selbar').classList.contains('hide')){hideBar();return}
 const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
 if(P.mode==='page'&&P.tap&&R.zoom<=1.01&&x<.25)go(R.page-1);
 else if(P.mode==='page'&&P.tap&&R.zoom<=1.01&&x>.75)go(R.page+1);
 else if(x>=.25&&x<=.75){$('reader').classList.toggle('full');lastW=0}
});


/* ---------- grifos e anotações no texto ---------- */
// Cada grifo: {id,page,rects:[[x,y,w,h] em fração da página],text,color,note,at}
const HLC={y:'amarelo',g:'verde',b:'azul',p:'rosa'};
const TC=new Map(); // conteúdo de texto por página (para a camada de seleção)
async function textLayer(box,page,vp,n){
 const tl=box.querySelector('.textLayer');if(!tl)return;
 tl.replaceChildren();tl.style.setProperty('--scale-factor',vp.scale);
 try{let tc=TC.get(n);if(!tc){tc=await page.getTextContent();TC.set(n,tc);if(TC.size>40)TC.delete(TC.keys().next().value)}
  if(!box.isConnected)return;
  await pdfjsLib.renderTextLayer({textContentSource:tc,container:tl,viewport:vp,textDivs:[]}).promise;
  const end=document.createElement('div');end.className='endOfContent';tl.append(end);
 }catch(e){console.warn('camada de texto',n,e)}
}
function drawHL(box,n){
 const hl=box&&box.querySelector('.hl');if(!hl||!R.book)return;
 hl.innerHTML=(R.book.highlights||[]).filter(h=>h.page===n).map(h=>h.rects.map(r=>`<i class="c-${esc(h.color)}" style="left:${r[0]*100}%;top:${r[1]*100}%;width:${r[2]*100}%;height:${r[3]*100}%"></i>`).join('')).join('');
}
const boxOf=n=>P.mode==='page'?(R.page===n?$('pw'):null):list.children[n-1];
const refreshHL=n=>drawHL(boxOf(n),n);
// junta os retângulos de uma seleção, linha por linha
function mergeRects(rs){
 rs.sort((a,b)=>a[1]-b[1]||a[0]-b[0]);const out=[];
 for(const r of rs){const l=out[out.length-1];
  if(l&&Math.abs((l[1]+l[3]/2)-(r[1]+r[3]/2))<Math.min(l[3],r[3])*.5&&r[0]<=l[0]+l[2]+.02){const x=Math.min(l[0],r[0]),y=Math.min(l[1],r[1]),x2=Math.max(l[0]+l[2],r[0]+r[2]),y2=Math.max(l[1]+l[3],r[1]+r[3]);l[0]=x;l[1]=y;l[2]=x2-x;l[3]=y2-y}
  else out.push([...r])}
 return out.map(r=>r.map(v=>Math.round(v*1e4)/1e4));
}
let SEL=null,EDIT=null,selT=0;
function readSelection(){
 const s=getSelection();if(!R.book||!s||s.isCollapsed||!s.rangeCount)return null;
 const rg=s.getRangeAt(0);const node=rg.startContainer.nodeType===1?rg.startContainer:rg.startContainer.parentElement;
 const box=node&&node.closest('.pgw');if(!box||!box.contains(rg.commonAncestorContainer.nodeType===1?rg.commonAncestorContainer:rg.commonAncestorContainer.parentElement)&&P.mode==='page')return null;
 const n=box.id==='pw'?R.page:+box.dataset.n;const B=box.getBoundingClientRect();
 const rects=[];for(const r of rg.getClientRects()){if(r.width<1||r.height<1)continue;
  const x=Math.max(r.left,B.left),y=Math.max(r.top,B.top),x2=Math.min(r.right,B.right),y2=Math.min(r.bottom,B.bottom);if(x2<=x||y2<=y)continue;
  rects.push([(x-B.left)/B.width,(y-B.top)/B.height,(x2-x)/B.width,(y2-y)/B.height])}
 const text=s.toString().replace(/\s+/g,' ').trim();
 return text&&rects.length?{page:n,rects:mergeRects(rects),text}:null;
}
document.addEventListener('selectionchange',()=>{clearTimeout(selT);selT=setTimeout(()=>{
 if(!R.book||PEN.on)return;const sel=readSelection();
 if(sel){SEL=sel;EDIT=null;showBar()}else if(!EDIT&&!document.activeElement.closest?.('#selbar'))hideBar();
},220)});
function showBar(){
 const bar=$('selbar');bar.classList.remove('hide');
 $('sbDel').classList.toggle('hide',!EDIT);$('sbNote').textContent=EDIT&&EDIT.note?'Editar nota':'Anotar';
 bar.querySelectorAll('.sw').forEach(b=>b.classList.toggle('on',!!EDIT&&b.dataset.c===EDIT.color));
}
function hideBar(){$('selbar').classList.add('hide');SEL=null;EDIT=null}
function clearSel(){try{getSelection().removeAllRanges()}catch{}}
// os botões não roubam a seleção
$('selbar').addEventListener('pointerdown',e=>e.preventDefault());
$('selbar').addEventListener('mousedown',e=>e.preventDefault());
function addHL(color){
 const b=R.book;if(!b||!SEL)return null;b.highlights=b.highlights||[];
 const h={id:uid(),page:SEL.page,rects:SEL.rects,text:SEL.text.slice(0,2000),color,note:'',at:Date.now()};
 b.highlights.push(h);persist(b);refreshHL(h.page);clearSel();return h;
}
$('selbar').addEventListener('click',async e=>{
 const t=e.target.closest('button');if(!t||!R.book)return;const b=R.book;
 if(t.dataset.c){
  if(EDIT){EDIT.color=t.dataset.c;persist(b);refreshHL(EDIT.page);hideBar();toast('Cor do grifo alterada')}
  else if(SEL){addHL(t.dataset.c);hideBar();toast(`Grifado em ${HLC[t.dataset.c]}`)}
 }else if(t.id==='sbNote'){
  const h=EDIT||addHL('y');if(!h)return;hideBar();
  const v=await ask('Anotação',`“${h.text.length>140?h.text.slice(0,140)+'…':h.text}”`,{textarea:h.note||'',yes:'Salvar'});
  if(v!==null){h.note=v.trim();h.edited=Date.now();persist(b);renderPanel();toast(h.note?'Anotação salva':'Grifo salvo')}
 }else if(t.id==='sbCopy'){const txt=(EDIT||SEL||{}).text;if(txt)copy(txt);clearSel();hideBar()}
 else if(t.id==='sbDel'&&EDIT){const h=EDIT;b.highlights=b.highlights.filter(x=>x.id!==h.id);persist(b);refreshHL(h.page);hideBar();renderPanel();toast('Grifo apagado')}
 else if(t.id==='sbX'){clearSel();hideBar()}
});
// tocar num grifo abre as opções dele
function hitHL(e){
 const box=e.target.closest&&e.target.closest('.pgw');if(!box||!R.book)return null;
 const n=box.id==='pw'?R.page:+box.dataset.n,B=box.getBoundingClientRect(),x=(e.clientX-B.left)/B.width,y=(e.clientY-B.top)/B.height;
 return(R.book.highlights||[]).find(h=>h.page===n&&h.rects.some(r=>x>=r[0]-.005&&x<=r[0]+r[2]+.005&&y>=r[1]-.005&&y<=r[1]+r[3]+.005))||null;
}
const hasSel=()=>{const s=getSelection();return s&&!s.isCollapsed};


/* ---------- modo lápis: arrastar o dedo sobre o texto para grifar ---------- */
P.penColor=P.penColor||'y';
const PEN={on:false,box:null,n:0,start:null,end:null,id:null,x0:0,y0:0,moved:false};
function caretAt(x,y){
 if(document.caretPositionFromPoint){const c=document.caretPositionFromPoint(x,y);return c&&c.offsetNode?{node:c.offsetNode,off:c.offset}:null}
 if(document.caretRangeFromPoint){const r=document.caretRangeFromPoint(x,y);return r?{node:r.startContainer,off:r.startOffset}:null}
 return null;
}
// ponto de texto mais próximo dentro da página (o dedo raramente cai exatamente na letra)
function textPoint(box,x,y){
 const c=caretAt(x,y);
 if(c&&c.node.nodeType===3&&box.contains(c.node)&&c.node.parentElement.closest('.textLayer'))return c;
 let best=null,bd=1e9;
 for(const sp of box.querySelectorAll('.textLayer span')){const t=sp.firstChild;if(!t||t.nodeType!==3||!t.data.trim())continue;
  const r=sp.getBoundingClientRect();const dx=x<r.left?r.left-x:x>r.right?x-r.right:0,dy=y<r.top?r.top-y:y>r.bottom?y-r.bottom:0;const d=dx*dx+dy*dy*4;
  if(d<bd){bd=d;best={sp,t,r}}}
 if(!best||bd>40*40)return null;
 const{t,r}=best;const f=Math.max(0,Math.min(1,(x-r.left)/Math.max(1,r.width)));return{node:t,off:Math.round(f*t.data.length)};
}
function penRange(){
 const a=PEN.start,b=PEN.end||PEN.start;if(!a)return null;const rg=document.createRange();
 try{rg.setStart(a.node,a.off);rg.setEnd(a.node,a.off);
  if(rg.comparePoint(b.node,b.off)<0){rg.setStart(b.node,b.off);rg.setEnd(a.node,a.off)}else rg.setEnd(b.node,b.off)}catch{return null}
 // encaixa em palavras inteiras, como um marca-texto
 const sn=rg.startContainer,en=rg.endContainer;
 if(sn.nodeType===3){let o=rg.startOffset;while(o>0&&/\S/.test(sn.data[o-1]))o--;rg.setStart(sn,o)}
 if(en.nodeType===3){let o=rg.endOffset;while(o<en.data.length&&/\S/.test(en.data[o]))o++;rg.setEnd(en,o)}
 return rg;
}
function rangeInfo(rg,box){
 const B=box.getBoundingClientRect(),rects=[];
 for(const r of rg.getClientRects()){if(r.width<1||r.height<1)continue;
  const x=Math.max(r.left,B.left),y=Math.max(r.top,B.top),x2=Math.min(r.right,B.right),y2=Math.min(r.bottom,B.bottom);if(x2<=x||y2<=y)continue;
  rects.push([(x-B.left)/B.width,(y-B.top)/B.height,(x2-x)/B.width,(y2-y)/B.height])}
 // texto com espaço entre os pedaços (cada linha do PDF é um pedaço separado)
 const parts=[];const w=document.createTreeWalker(rg.commonAncestorContainer.nodeType===3?rg.commonAncestorContainer.parentNode:rg.commonAncestorContainer,NodeFilter.SHOW_TEXT);
 while(w.nextNode()){const t=w.currentNode;if(!rg.intersectsNode(t))continue;let str=t.data;if(t===rg.endContainer)str=str.slice(0,rg.endOffset);if(t===rg.startContainer)str=str.slice(rg.startOffset);parts.push(str)}
 return{rects:mergeRects(rects),text:parts.join(' ').replace(/\s+/g,' ').trim()};
}
function penPreview(){
 const hl=PEN.box&&PEN.box.querySelector('.hl');if(!hl)return;hl.querySelectorAll('.pv').forEach(e=>e.remove());
 const rg=penRange();if(!rg||rg.collapsed)return;const{rects}=rangeInfo(rg,PEN.box);
 hl.insertAdjacentHTML('beforeend',rects.map(r=>`<i class="pv c-${P.penColor}" style="left:${r[0]*100}%;top:${r[1]*100}%;width:${r[2]*100}%;height:${r[3]*100}%"></i>`).join(''));
}
function setPen(on){
 PEN.on=on;$('reader').classList.toggle('pen',on);$('penBtn').setAttribute('aria-pressed',on);$('penbar').classList.toggle('hide',!on);
 if(on){clearSel();hideBar();syncPenBar();toast('Lápis ligado: arraste o dedo sobre o texto para grifar.',3000)}
}
function syncPenBar(){$('penbar').querySelectorAll('.sw').forEach(b=>b.classList.toggle('on',b.dataset.c===P.penColor))}
$('penBtn').onclick=()=>setPen(!PEN.on);
$('penOff').onclick=()=>setPen(false);
$('penbar').addEventListener('pointerdown',e=>e.preventDefault());
$('penbar').addEventListener('click',e=>{const c=e.target.closest('[data-c]');if(c){P.penColor=c.dataset.c;savePrefs();syncPenBar()}});
stage.addEventListener('pointerdown',e=>{
 if(!PEN.on||!R.book||(e.pointerType==='mouse'&&e.button!==0))return;
 const box=e.target.closest&&e.target.closest('.pgw');if(!box)return;
 e.preventDefault();e.stopPropagation();
 PEN.box=box;PEN.n=box.id==='pw'?R.page:+box.dataset.n;PEN.id=e.pointerId;PEN.x0=e.clientX;PEN.y0=e.clientY;PEN.moved=false;
 PEN.start=textPoint(box,e.clientX,e.clientY);PEN.end=null;
 try{stage.setPointerCapture(e.pointerId)}catch{}
},{capture:true});
stage.addEventListener('pointermove',e=>{
 if(!PEN.on||PEN.id!==e.pointerId||!PEN.box)return;e.preventDefault();
 if(Math.hypot(e.clientX-PEN.x0,e.clientY-PEN.y0)>6)PEN.moved=true;
 if(!PEN.start){PEN.start=textPoint(PEN.box,e.clientX,e.clientY);return}
 const p=textPoint(PEN.box,e.clientX,e.clientY);if(p){PEN.end=p;penPreview()}
},{capture:true});
function penEnd(e){
 if(!PEN.on||PEN.id!==e.pointerId)return;PEN.id=null;
 const box=PEN.box;PEN.box=null;if(!box)return;box.querySelectorAll('.hl .pv').forEach(x=>x.remove());
 if(!PEN.moved){const h=hitHL(e);if(h){EDIT=h;SEL=null;showBar()}return} // toque simples num grifo: abre opções
 const rg=penRange();if(!rg||rg.collapsed)return;
 const{rects,text}=rangeInfo(rg,box);if(!text||!rects.length)return;
 const b=R.book;b.highlights=b.highlights||[];
 b.highlights.push({id:uid(),page:PEN.n,rects,text:text.slice(0,2000),color:P.penColor,note:'',at:Date.now()});
 persist(b);refreshHL(PEN.n);if(!$('panel').classList.contains('hide'))renderPanel();
}
stage.addEventListener('pointerup',penEnd,{capture:true});
stage.addEventListener('pointercancel',e=>{if(PEN.id===e.pointerId){PEN.id=null;if(PEN.box)PEN.box.querySelectorAll('.hl .pv').forEach(x=>x.remove());PEN.box=null}},{capture:true});

/* ---------- texto da página (busca e voz) ---------- */
async function pageText(n){
 if(R.text.has(n))return R.text.get(n);
 const p=await R.doc.getPage(n);const tc=await p.getTextContent();
 const t=tc.items.map(i=>(i.str||'')+(i.hasEOL?'\n':'')).join(' ').replace(/-\n\s*/g,'').replace(/\s+/g,' ').trim();
 R.text.set(n,t);return t;
}

/* ---------- sumário ---------- */
async function loadToc(){
 const doc=R.doc,out=[];
 try{const ol=await doc.getOutline();
  const walk=async(items,d)=>{for(const it of items||[]){let p=null;try{let dest=it.dest;if(typeof dest==='string')dest=await doc.getDestination(dest);
   if(Array.isArray(dest)&&dest[0]!=null)p=typeof dest[0]==='object'?(await doc.getPageIndex(dest[0]))+1:(Number.isInteger(dest[0])?dest[0]+1:null)}catch{}
   out.push({t:String(it.title||'').trim()||'(sem título)',p,d});if(d<2)await walk(it.items,d+1)}};
  await walk(ol,0)}catch{}
 if(doc!==R.doc)return;R.toc=out;updEta();renderPanel();
}

/* ---------- busca no livro ---------- */
let searchTok=0;
$('sform').onsubmit=async e=>{
 e.preventDefault();const q=$('sq').value.trim();if(!q||!R.doc)return;
 const tok=++searchTok,doc=R.doc,nq=norm(q),res=$('sres');res.innerHTML='';let hits=0;
 for(let n=1;n<=doc.numPages;n++){
  if(tok!==searchTok||doc!==R.doc)return;
  if(n%5===1)$('sstat').textContent=`Procurando… página ${n} de ${doc.numPages}`;
  const t=await pageText(n);const nt=norm(t);let i=nt.indexOf(nq),k=0;
  while(i>=0&&k<3&&hits<300){const a=Math.max(0,i-60),z=Math.min(t.length,i+nq.length+80);
   res.insertAdjacentHTML('beforeend',`<li data-go="${n}"><b style="color:var(--acc)">pág. ${n}</b><p>${a?'…':''}${esc(t.slice(a,i))}<mark>${esc(t.slice(i,i+nq.length))}</mark>${esc(t.slice(i+nq.length,z))}${z<t.length?'…':''}</p></li>`);
   hits++;k++;i=nt.indexOf(nq,i+nq.length)}
  if(hits>=300)break;
 }
 $('sstat').textContent=hits?`${hits}${hits>=300?'+':''} resultado${hits>1?'s':''} para “${q}”`:`Nada encontrado para “${q}”. Se o PDF for uma imagem escaneada, não há texto para buscar.`;
};
$('sres').onclick=e=>{const li=e.target.closest('[data-go]');if(li){go(+li.dataset.go);if(innerWidth<700)$('panel').classList.add('hide')}};

/* ---------- ler em voz alta ---------- */
// Dois motores: "Neural" (Piper, roda no aparelho, voz mais natural) e "Do aparelho" (vozes do sistema).
const PIPER_VOICE='pt_BR-faber-medium';
const T={on:false,tok:0,audio:null,stopFn:null};
const PV={w:null,ready:false,busy:false,inited:false,seq:0,pend:new Map()};
const libURL=p=>new URL('lib/piper/'+p,location.href).href;
// conversa com o worker da voz neural
function pw(type,data={},onProg){
 if(!PV.w){PV.w=new Worker('lib/piper/worker.js',{type:'module'});
  PV.w.onmessage=e=>{const m=e.data,h=PV.pend.get(m.id);if(!h)return;if(m.progress){h.onProg&&h.onProg(m.progress);return}PV.pend.delete(m.id);m.error?h.rej(new Error(m.error)):h.res(m)};
  PV.w.onerror=e=>{for(const h of PV.pend.values())h.rej(new Error('worker'));PV.pend.clear();PV.w=null;PV.inited=false}}
 const id=++PV.seq;return new Promise((res,rej)=>{PV.pend.set(id,{res,rej,onProg});PV.w.postMessage({id,type,...data})});
}
async function piperCheck(){try{PV.ready=(await pw('stored')).list.includes(PIPER_VOICE)}catch{PV.ready=false}updVoiceUI()}
async function piperSession(onProg){
 if(!PV.inited){await pw('init',{voiceId:PIPER_VOICE,wasmPaths:{onnxWasm:libURL(''),piperData:libURL('piper_phonemize.data'),piperWasm:libURL('piper_phonemize.wasm')}},onProg);PV.inited=true;PV.ready=true}
 return{predict:text=>pw('predict',{text}).then(m=>m.blob)};
}
async function piperDownload(){
 if(PV.busy)return;PV.busy=true;updVoiceUI();
 const bar=$('pBar');bar.classList.remove('hide');
 try{await piperSession(p=>{if(p&&p.total){bar.firstElementChild.style.width=Math.round(p.loaded/p.total*100)+'%';$('pStat').textContent=`Baixando voz… ${Math.round(p.loaded/1048576)} de ${Math.round(p.total/1048576)} MB`}});
  if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  toast('Voz neural pronta');
 }catch(e){console.error(e);toast('Não consegui baixar a voz. Confira a internet e tente de novo.',4000)}
 PV.busy=false;bar.classList.add('hide');updVoiceUI();
}
function sysVoices(){const vs=speechSynthesis.getVoices();const pt=vs.filter(v=>/^pt/i.test(v.lang));return pt.length?pt:vs}
const nat=v=>/natural|neural|online|premium|enhanced|google/i.test(v.name);
function sysVoice(){const vs=sysVoices();return vs.find(v=>v.voiceURI===P.voiceURI)||vs.filter(v=>/pt-BR|pt_BR/i.test(v.lang)).sort((a,b)=>nat(b)-nat(a))[0]||vs[0]||null}
function updVoiceUI(){
 if(!$('segEngine'))return;seg('segEngine',P.engine);
 $('vPiper').classList.toggle('hide',P.engine!=='piper');$('vSys').classList.toggle('hide',P.engine!=='system');
 if(!PV.busy)$('pStat').textContent=PV.ready?'Voz neural “Faber” (pt-BR) instalada. Funciona offline.':'Voz neural em português, gerada no próprio aparelho. Precisa baixar uma vez (60 MB, de preferência no Wi-Fi).';
 $('pDl').classList.toggle('hide',PV.ready);$('pDl').disabled=PV.busy;
 if('speechSynthesis' in window){const vs=sysVoices(),cur=sysVoice();
  $('vSel').innerHTML=vs.length?vs.map(v=>`<option value="${esc(v.voiceURI)}"${cur&&v.voiceURI===cur.voiceURI?' selected':''}>${esc(v.name)} (${esc(v.lang)})${nat(v)?' ★':''}</option>`).join(''):'<option>Nenhuma voz encontrada</option>'}
}
if('speechSynthesis' in window)speechSynthesis.addEventListener?.('voiceschanged',updVoiceUI);
// fala um trecho; resolve quando termina ou quando a leitura é parada
function saySys(text,tok){return new Promise(res=>{
 const u=new SpeechSynthesisUtterance(text);u.lang='pt-BR';const v=sysVoice();if(v)u.voice=v;u.rate=+P.rate||1;
 const done=()=>{T.stopFn=null;res()};u.onend=done;u.onerror=done;T.stopFn=()=>{speechSynthesis.cancel();done()};
 if(tok===T.tok)speechSynthesis.speak(u);else done()})}
// Um só player, "liberado" no momento do toque: o celular bloqueia áudio que começa
// segundos depois do toque, e a voz neural leva alguns segundos para ficar pronta.
const AU=new Audio();AU.preload='auto';
const SILENT=(()=>{const n=800,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
 w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
 return URL.createObjectURL(new Blob([b],{type:'audio/wav'}))})();
function unlockAudio(){try{AU.src=SILENT;AU.muted=false;const p=AU.play();p&&p.catch(()=>{})}catch{}}
function playBlob(blob,tok){return new Promise(res=>{
 if(tok!==T.tok)return res('stop');
 const url=URL.createObjectURL(blob);let fin=false;
 const done=r=>{if(fin)return;fin=true;AU.onended=AU.onerror=null;URL.revokeObjectURL(url);T.stopFn=null;res(r)};
 AU.onended=()=>done('ok');AU.onerror=()=>done('erro');T.stopFn=()=>{AU.pause();done('stop')};
 AU.src=url;AU.playbackRate=+P.rate||1;AU.preservesPitch=true;T.audio=AU;
 AU.play().catch(e=>done(e&&e.name==='NotAllowedError'?'bloqueado':'erro'))})}
function chunksOf(txt){const out=[];let cur='';for(const s of (txt.match(/[^.!?;:]+[.!?;:]*\s*/g)||[txt])){if((cur+s).length>180&&cur){out.push(cur);cur=''}cur+=s}if(cur.trim())out.push(cur);return out}
async function readPage(){
 const tok=T.tok;if(!T.on||!R.doc)return;
 const pageNo=R.page;const txt=await pageText(pageNo);if(tok!==T.tok||!T.on)return;
 const parts=chunksOf(txt);let neural=P.engine==='piper';
 let ses=null;if(neural){try{ses=await piperSession()}catch(e){console.error(e);neural=false;if(tok===T.tok)toast('Voz neural indisponível agora — usando a voz do aparelho',3500)}}
 if(!neural&&!('speechSynthesis' in window)){stopTTS();toast('Este navegador não tem leitura em voz alta');return}
 if(neural&&parts.length){
  const gen=i=>(T.carry&&T.carry.page===pageNo&&T.carry.text===parts[i]&&i===0)?T.carry.p:ses.predict(parts[i]);
  let next=gen(0);T.carry=null;
  for(let i=0;i<parts.length;i++){
   let blob;try{blob=await next}catch(e){console.error(e);stopTTS();toast('A voz neural deu erro: '+(e.message||e)+'. Tente “Do aparelho” em Ajustes.',6000);return}
   if(tok!==T.tok||!T.on)return;
   // prepara a próxima frase (ou a 1ª da próxima página) enquanto esta toca
   if(i+1<parts.length)next=gen(i+1);
   else if(pageNo<N())pageText(pageNo+1).then(t=>{const c=chunksOf(t)[0];if(c&&tok===T.tok)T.carry={page:pageNo+1,text:c,p:ses.predict(c)}}).catch(()=>{});
   const r=await playBlob(blob,tok);
   if(r==='bloqueado'){stopTTS();toast('O celular bloqueou o som. Toque no alto-falante de novo.',5000);return}
   if(r==='stop'||tok!==T.tok||!T.on)return;
  }
 }else if(!neural){for(const part of parts){if(tok!==T.tok||!T.on)return;await saySys(part,tok)}}
 if(tok!==T.tok||!T.on)return;
 if(R.page<N()){go(R.page+1,{fromTTS:true});readPage()}else{stopTTS();toast('Fim do livro')}
}
function restartTTS(){T.tok++;T.stopFn&&T.stopFn();try{speechSynthesis.cancel()}catch{}readPage()}
function stopTTS(){if(!T.on)return;T.on=false;T.tok++;T.carry=null;T.stopFn&&T.stopFn();try{speechSynthesis.cancel()}catch{}$('tts').classList.remove('on');$('tts').setAttribute('aria-label','Ler em voz alta')}
$('tts').onclick=()=>{
 if(T.on){stopTTS();return}
 if(P.engine==='piper'&&!PV.ready){openPanel('opts');toast('Baixe a voz neural uma vez, ou escolha “Do aparelho”.',4000);return}
 if(P.engine==='piper')unlockAudio();
 T.on=true;T.tok++;T.carry=null;$('tts').classList.add('on');$('tts').setAttribute('aria-label','Parar leitura');readPage();toast(P.engine==='piper'?'Preparando a voz… começa em alguns segundos.':'Lendo em voz alta. Toque de novo para parar.',3500);
};
$('segEngine').onclick=e=>{const v=e.target.dataset.v;if(!v)return;P.engine=v;savePrefs();updVoiceUI();if(T.on)restartTTS()};
$('vSel').onchange=e=>{P.voiceURI=e.target.value;savePrefs();if(T.on&&P.engine==='system')restartTTS()};
$('pDl').onclick=piperDownload;
$('vTest').onclick=async()=>{
 const s='Olá! Esta é a voz que vai ler os seus livros. Dá para ajustar a velocidade logo acima.';
 stopTTS();const tok=++T.tok;
 if(P.engine==='piper'){if(!PV.ready){toast('Baixe a voz neural primeiro');return}unlockAudio();try{$('vTest').textContent='Gerando…';const b=await (await piperSession()).predict(s);$('vTest').textContent='Ouvir amostra';const r=await playBlob(b,tok);if(r==='bloqueado')toast('O celular bloqueou o som. Toque de novo.')}catch(e){$('vTest').textContent='Ouvir amostra';toast('Não consegui gerar a amostra: '+(e.message||e),5000)}}
 else if('speechSynthesis' in window)saySys(s,tok);
};

/* ---------- marcadores ---------- */
const marked=()=>(R.book.bookmarks||[]).some(m=>m.page===R.page);
function syncMark(){const on=R.book&&marked();$('bm').classList.toggle('on',!!on);$('bm').setAttribute('aria-label',on?'Remover marcador':'Marcar esta página');$('bm2').textContent=on?`Remover marcador da pág. ${R.page}`:`Marcar a pág. ${R.page}`}
function toggleMark(){
 const b=R.book;b.bookmarks=b.bookmarks||[];
 if(marked()){b.bookmarks=b.bookmarks.filter(m=>m.page!==R.page);toast('Marcador removido')}
 else{b.bookmarks.push({page:R.page,at:Date.now()});b.bookmarks.sort((a,c)=>a.page-c.page);toast(`Página ${R.page} marcada`)}
 persist(b);syncMark();renderPanel();
}
$('bm').onclick=toggleMark;$('bm2').onclick=toggleMark;

/* ---------- painel ---------- */
let tab='toc',editing=null;
function openPanel(t){$('panel').classList.remove('hide');if(t)setTab(t);else renderPanel()}
function setTab(t){tab=t;document.querySelectorAll('.tabs button').forEach(x=>x.setAttribute('aria-selected',x.dataset.t===t));['toc','find','notes','marks','opts'].forEach(k=>$('t-'+k).classList.toggle('hide',k!==t));renderPanel();if(t==='find')setTimeout(()=>$('sq').focus(),50)}
$('pnl').onclick=()=>openPanel();$('aa').onclick=()=>openPanel('opts');
$('pclose').onclick=()=>$('panel').classList.add('hide');
document.querySelector('.tabs').onclick=e=>{const t=e.target.closest('[data-t]');if(t)setTab(t.dataset.t)};
const dt=t=>new Date(t).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'});
const seg=(id,v)=>$(id).querySelectorAll('button[data-v]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===v));
function renderPanel(){
 const b=R.book;if(!b||$('panel').classList.contains('hide'))return;
 if(tab==='toc'){
  const toc=R.toc;
  if(!toc)$('toclist').innerHTML='<li class="empty">Carregando sumário…</li>';
  else if(!toc.length)$('toclist').innerHTML='<li class="empty">Este PDF não tem sumário embutido. Use a busca ou os marcadores para navegar.</li>';
  else{let cur=-1;toc.forEach((t,i)=>{if(t.p&&t.p<=R.page)cur=i});
   $('toclist').innerHTML=toc.map((t,i)=>`<li><button class="d${t.d}${i===cur?' cur':''}" ${t.p?`data-go="${t.p}"`:'disabled'}>${esc(t.t)}<span>${t.p||''}</span></button></li>`).join('')}
 }
 if(tab==='notes'){
  $('nhint').textContent=editing?'Editando nota':`Nota da página ${R.page}`;$('ncancel').classList.toggle('hide',!editing);
  const items=allNotes(b);$('ncopy').classList.toggle('hide',!items.length);
  $('nlist').innerHTML=items.length?items.map(itemHTML).join(''):'<li class="empty" style="border:0;background:none;padding:0">Nada ainda. Para grifar, segure o dedo sobre uma palavra do texto, arraste para escolher o trecho e toque numa cor.</li>';
 }
 if(tab==='marks'){
  const ms=b.bookmarks||[];
  $('mlist').innerHTML=ms.length?ms.map(m=>`<li class="row" style="margin:0"><span><button class="pgb" data-go="${m.page}">pág. ${m.page}</button><small>marcada em ${dt(m.at)}</small></span><span class="acts"><button data-um="${m.page}">Remover</button></span></li>`).join(''):'<li class="empty" style="border:0;background:none;padding:0">Toque na fita lá em cima para marcar uma página.</li>';
 }
 if(tab==='opts'){
  seg('segMode',P.mode);seg('segTheme',P.theme);seg('segStatus',b.status||'quero');
  $('optTap').checked=P.tap;$('optAwake').checked=P.awake;$('rate').value=String(P.rate);updVoiceUI();updStorage();
  if(document.activeElement!==$('ren'))$('ren').value=b.title;
  $('where').textContent=`Arquivo: ${b.file||b.title}${b.size?' · '+(b.size/1048576).toFixed(1).replace('.',',')+' MB':''} · tempo lido: ${fmtDur(b.readMs||0)}.`;
 }
}
$('panel').addEventListener('click',e=>{
 const b=R.book;if(!b)return;const t=e.target.closest('button');if(!t)return;
 if(t.dataset.go){go(+t.dataset.go);if(innerWidth<700)$('panel').classList.add('hide')}
 else if(t.dataset.rm){ask('Apagar anotação?','Essa nota será removida.',{yes:'Apagar',danger:true}).then(ok=>{if(!ok)return;b.notes=b.notes.filter(n=>n.id!==t.dataset.rm);persist(b);renderPanel()})}
 else if(t.dataset.ed){const n=b.notes.find(n=>n.id===t.dataset.ed);if(n){editing=n.id;$('ntxt').value=n.text;$('ntxt').focus();renderPanel()}}
 else if(t.dataset.um){b.bookmarks=b.bookmarks.filter(m=>m.page!==+t.dataset.um);persist(b);syncMark();renderPanel()}
 else if(t.dataset.hed){const h=(b.highlights||[]).find(x=>x.id===t.dataset.hed);if(h)ask('Anotação',`“${h.text.length>140?h.text.slice(0,140)+'…':h.text}”`,{textarea:h.note||'',yes:'Salvar'}).then(v=>{if(v===null)return;h.note=v.trim();persist(b);renderPanel()})}
 else if(t.dataset.hrm){ask('Apagar grifo?','O trecho deixa de ficar marcado.',{yes:'Apagar',danger:true}).then(ok=>{if(!ok)return;const h=b.highlights.find(x=>x.id===t.dataset.hrm);b.highlights=b.highlights.filter(x=>x.id!==t.dataset.hrm);persist(b);if(h)refreshHL(h.page);renderPanel()})}
});
// notas da página + grifos, em ordem de página
function allNotes(b){return[...(b.notes||[]).map(n=>({...n,k:'n'})),...(b.highlights||[]).map(h=>({...h,k:'h'}))].sort((a,c)=>a.page-c.page||(a.rects&&c.rects?a.rects[0][1]-c.rects[0][1]:0)||a.at-c.at)}
function itemHTML(n){
 const head=`<div class="row" style="margin:0"><span><button class="pgb" data-go="${n.page}">pág. ${n.page}</button><small>${dt(n.at)}</small></span><span class="acts">`;
 if(n.k==='h')return`<li>${head}<button data-hed="${esc(n.id)}">${n.note?'Editar nota':'Anotar'}</button><button data-hrm="${esc(n.id)}">Apagar</button></span></div><p class="quote c-${esc(n.color)}">${esc(n.text)}</p>${n.note?`<p>${esc(n.note)}</p>`:''}</li>`;
 return`<li>${head}<button data-ed="${esc(n.id)}">Editar</button><button data-rm="${esc(n.id)}">Apagar</button></span></div><p>${esc(n.text)}</p></li>`;
}
$('nsave').onclick=()=>{
 const b=R.book,txt=$('ntxt').value.trim();if(!b||!txt)return;b.notes=b.notes||[];
 if(editing){const n=b.notes.find(n=>n.id===editing);if(n){n.text=txt;n.edited=Date.now()}editing=null}
 else b.notes.push({id:uid(),page:R.page,text:txt,at:Date.now()});
 $('ntxt').value='';persist(b);renderPanel();toast('Nota salva');
};
$('ncancel').onclick=()=>{editing=null;$('ntxt').value='';renderPanel()};
const notesMd=b=>`## ${b.title}\n\n`+allNotes(b).map(n=>n.k==='h'?`- **p. ${n.page}** — “${n.text}”${n.note?`\n  ${n.note}`:''}`:`- **p. ${n.page}** — ${n.text}`).join('\n');
async function copy(text){try{await navigator.clipboard.writeText(text);toast('Copiado')}catch{toast('Não consegui copiar')}}
$('ncopy').onclick=()=>copy(notesMd(R.book));

/* ajustes */
function applyTheme(){const r=$('reader');r.classList.remove('t-sepia','t-noite');if(P.theme!=='claro')r.classList.add('t-'+P.theme)}
$('segMode').onclick=e=>{const v=e.target.dataset.v;if(!v||v===P.mode)return;P.mode=v;savePrefs();setupView();go(R.page,{first:true});renderPanel()};
$('segTheme').onclick=e=>{const v=e.target.dataset.v;if(!v)return;P.theme=v;savePrefs();applyTheme();renderPanel()};
$('segStatus').onclick=e=>{const v=e.target.dataset.v;if(!v||!R.book)return;R.book.status=v;persist(R.book);renderPanel()};
$('optTap').onchange=e=>{P.tap=e.target.checked;savePrefs()};
$('optAwake').onchange=e=>{P.awake=e.target.checked;savePrefs();wake(P.awake)};
$('rate').onchange=e=>{P.rate=+e.target.value;savePrefs();if(T.audio)T.audio.playbackRate=P.rate;else if(T.on)restartTTS()};
$('ren').onchange=e=>{const v=e.target.value.trim();if(!v||!R.book)return;R.book.title=v;$('rtitle').textContent=v;persist(R.book)};
$('del').onclick=async()=>{
 const b=R.book;if(!b||!await ask('Remover este livro?',`“${b.title}” sai da estante, com suas notas e marcadores.`,{yes:'Remover',danger:true}))return;
 closeReader();S.books.delete(b.id);R.cache.delete(b.id);
 try{await idb.del(b.id);await idb.delFile(b.id)}catch{toast('Não consegui remover tudo agora')}
 renderLib();toast('Livro removido');
};

/* ---------- caderno (todas as notas) ---------- */
function renderNb(){
 const q=norm($('nbq').value.trim());
 const books=[...S.books.values()].filter(b=>allNotes(b).length).sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));
 const html=books.map(b=>{const ns=allNotes(b).filter(n=>!q||norm(n.text+' '+(n.note||'')).includes(q)||norm(b.title).includes(q));
  return ns.length?`<h3>${esc(b.title)}</h3><ul class="list" style="margin-top:6px">${ns.map(n=>`<li><button class="pgb" data-b="${esc(b.id)}" data-p="${n.page}">pág. ${n.page}</button><small style="color:var(--mut)">${dt(n.at)}</small>${n.k==='h'?`<p class="quote c-${esc(n.color)}">${esc(n.text)}</p>${n.note?`<p>${esc(n.note)}</p>`:''}`:`<p>${esc(n.text)}</p>`}</li>`).join('')}</ul>`:''}).join('');
 $('nbList').innerHTML=html||`<p class="empty" style="margin-top:20px">${books.length?'Nada com esse termo.':'Você ainda não grifou nem anotou nada. Abra um livro e segure o dedo sobre o texto para grifar.'}</p>`;
}
$('nbBtn').onclick=()=>{$('nb').classList.remove('hide');document.body.style.overflow='hidden';history.pushState({nb:1},'','#caderno');renderNb()};
const closeNb=()=>{$('nb').classList.add('hide');document.body.style.overflow='';if(location.hash==='#caderno')history.back()};
$('nbClose').onclick=closeNb;$('nbq').oninput=renderNb;
$('nbCopy').onclick=()=>copy([...S.books.values()].filter(b=>allNotes(b).length).map(notesMd).join('\n\n'));
$('nbList').onclick=e=>{const t=e.target.closest('[data-b]');if(!t)return;$('nb').classList.add('hide');history.replaceState(null,'',location.pathname);openBook(t.dataset.b,+t.dataset.p)};

/* ---------- backup ---------- */
$('exp').onclick=()=>{
 const data={app:'estante',v:2,at:new Date().toISOString(),stats:ST,books:[...S.books.values()].map(({cover,...b})=>b)};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));
 a.download=`estante-backup-${dayKey()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('imp').onclick=()=>$('impf').click();
$('impf').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const data=JSON.parse(await f.text());if(data.app!=='estante'||!Array.isArray(data.books))throw 0;
  let n=0;
  for(const inc of data.books){
   const cur=[...S.books.values()].find(b=>b.id===inc.id||(b.file&&b.file===inc.file&&b.pages===inc.pages));if(!cur)continue;
   cur.page=Math.max(1,Math.min(cur.pages,+inc.page||1));
   const ids=new Set((cur.notes||[]).map(x=>x.id));cur.notes=[...(cur.notes||[]),...(inc.notes||[]).filter(x=>x&&!ids.has(x.id))];
   const hids=new Set((cur.highlights||[]).map(x=>x.id));cur.highlights=[...(cur.highlights||[]),...(inc.highlights||[]).filter(x=>x&&Array.isArray(x.rects)&&!hids.has(x.id))];
   const pgs=new Set((cur.bookmarks||[]).map(x=>x.page));cur.bookmarks=[...(cur.bookmarks||[]),...(inc.bookmarks||[]).filter(x=>x&&!pgs.has(x.page))].sort((a,c)=>a.page-c.page);
   for(const k of ['title','status'])if(inc[k])cur[k]=String(inc[k]);
   cur.readMs=Math.max(cur.readMs||0,+inc.readMs||0);cur.turns=Math.max(cur.turns||0,+inc.turns||0);
   persist(cur);n++;
  }
  if(data.stats&&data.stats.days){for(const[k,v]of Object.entries(data.stats.days))ST.days[k]=Math.max(ST.days[k]||0,+v||0);saveStats()}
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
idb.all().then(list=>{for(const b of list)S.books.set(b.id,b);renderLib();if(list.length)askPersist()}).catch(()=>{renderLib();toast('Este navegador não deixa salvar livros (modo anônimo?)',5000)});
if(!window.pdfjsLib)toast('Não consegui carregar o leitor de PDF.',5000);
piperCheck();
if(location.hash)history.replaceState(null,'',location.pathname+location.search);
}
