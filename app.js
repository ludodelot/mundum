/* Mundum: abre Markdown y lo muestra como un documento. Sin servidor ni compilación. */
{
const $=i=>document.getElementById(i),B=document.body,V=$('view'),D=$('doc'),S=$('src');
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt()+';');
const {separar,notas,marcarTarea,abrirTexto,cerrarTexto,nombreBase:base,ancla:slug}=Nucleo;
const solo=window.top===window; /* dentro de un marco no se puede guardar ni imprimir */
const imgs={};
let st={docs:[['Abrir una cafetería.md','s1'],['Pan de aceite.md','s2'],['Ordenar fotos.md','s3']].map(([n,i])=>({n,t:$(i).textContent.trim()+'\n'})),cur:0,mode:'leer',look:'libro',size:0};
let heads=[],hits=[],at=0,timer;
try{Object.assign(st,JSON.parse(localStorage.getItem('lector-aspecto')||'{}'))}catch{}

const inline=(name,start,re,make,html)=>({name,level:'inline',start:s=>{const i=s.search(start);return i<0?undefined:i},tokenizer(s){const m=re.exec(s);if(m)return{type:name,raw:m[0],...make(m,this.lexer)}},renderer(t){return html(t,this.parser)}});
marked.use({gfm:true,extensions:[
inline('wiki',/!?\[\[/,/^(!?)\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/,m=>({pic:m[1],to:m[2],label:m[3]||m[2]}),t=>t.pic?`<img src="${esc(t.to)}" alt="${esc(t.label)}">`:`<a class="wiki" tabindex="0" role="link" data-to="${esc(t.to)}">${esc(t.label)}</a>`),
inline('hi',/==/,/^==(?=\S)([^\n]+?)==/,(m,l)=>({tokens:l.inlineTokens(m[1])}),(t,p)=>`<mark>${p.parseInline(t.tokens)}</mark>`),
inline('foot',/\[\^/,/^\[\^([^\]\s]+)\]/,m=>({k:m[1]}),t=>`<sup><a href="#nota-${esc(t.k)}">${esc(t.k)}</a></sup>`)]});

/* Las imágenes nunca se cargan solas: el atributo src se aparta antes de llegar a la página */
DOMPurify.addHook('afterSanitizeAttributes',n=>{const s=n.getAttribute?.('src');if(s!=null&&!/^data:image\//.test(s)){n.setAttribute('data-src',s);n.removeAttribute('src')}});
const limpio=h=>DOMPurify.sanitize(h,{USE_PROFILES:{html:true},FORBID_TAGS:['style','form','button','textarea','select','video','audio','source','picture','track'],FORBID_ATTR:['style','id','name','srcset','background','poster']});
const day=v=>/^\d{4}-\d\d-\d\d$/.test(v)?new Date(v+'T12:00').toLocaleDateString('es',{day:'numeric',month:'long',year:'numeric'}):v;

function render(){
 const d=st.docs[st.cur],{props,cuerpo}=separar(d.t),pie=notas(cuerpo);
 D.innerHTML=limpio(marked.parse(pie.texto));
 const title=props.find(p=>/^(title|t[ií]tulo)$/i.test(p[0]));
 if(title&&!D.querySelector('h1')){const h=document.createElement('h1');h.textContent=title[1].join(', ');D.prepend(h)}
 const show=props.filter(p=>p!==title&&p[1].length);
 if(show.length){const l=document.createElement('dl');l.className='props';l.innerHTML=show.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v.map(day).join(', '))}</dd></div>`).join('');const h=D.querySelector('h1');
  if(h&&h===D.firstElementChild){const p=h.nextElementSibling;(p&&p.tagName==='P'?p:h).after(l)}else D.prepend(l)}
 for(const q of D.querySelectorAll('blockquote')){const p=q.firstElementChild,m=p&&p.tagName==='P'&&/^\[!([\w-]+)\][+-]?[ \t]*([^\n]*)\n?/.exec(p.innerHTML);if(!m)continue;
  const c=document.createElement('div'),k=m[1].toLowerCase();c.className='call '+k;p.innerHTML=p.innerHTML.slice(m[0].length);if(!p.innerHTML.trim())p.remove();
  const names={note:'Nota',tip:'Consejo',warning:'Atención',important:'Importante',caution:'Cuidado',danger:'Peligro',info:'Información',example:'Ejemplo',question:'Pregunta'},b=document.createElement('b');
  b.className='t';b.innerHTML=m[2]||esc(names[k]||m[1]);c.append(b,...q.childNodes);q.replaceWith(c)}
 [...D.querySelectorAll('li input[type=checkbox]')].forEach((x,i)=>{const li=x.closest('li'),w=document.createElement('div');li.className='task'+(x.checked?' done':'');x.disabled=false;x.remove();w.append(...li.childNodes);li.append(x,w);x.setAttribute('aria-label',w.textContent.trim().split('\n')[0]);x.onchange=()=>tick(i)});
 for(const t of D.querySelectorAll('table')){const w=document.createElement('div');w.className='scroll';t.replaceWith(w);w.append(t);const r=[...t.rows];
  for(let c=0;c<(r[0]?.cells.length||0);c++){const v=r.slice(1).map(x=>x.cells[c]?.textContent.trim()).filter(Boolean);if(v.length&&v.every(s=>/^[-+−~≈$€£]?\s?\d[\d.,\s]*\s?(%|€|\$|£|[A-Za-z]{1,3})?$/.test(s)))for(const x of r)x.cells[c]?.classList.add('num')}}
 for(const p of D.querySelectorAll('pre')){const c=p.querySelector('code');if(!c)continue;const lang=/language-([\w+#-]+)/.exec(c.className)?.[1],raw=c.textContent;
  if(lang&&window.hljs?.getLanguage(lang))c.innerHTML=hljs.highlight(raw,{language:lang}).value;
  const w=document.createElement('div'),b=document.createElement('button');w.className='code';b.textContent='Copiar';b.onclick=()=>copy(raw,'Código copiado');p.replaceWith(w);w.append(p,b)}
 for(const g of D.querySelectorAll('img[data-src]')){const src=g.dataset.src;let f=src.split(/[?#]/)[0].split('/').pop();try{f=decodeURIComponent(f)}catch{}
  if(imgs[f.toLowerCase()]){g.src=imgs[f.toLowerCase()];continue}
  const web=/^https:/.test(src),s=document.createElement(web?'button':'span'),nm=(g.alt&&g.alt!==f?g.alt+' · ':'')+(f||'Imagen');s.className='noimg';
  s.textContent=nm+(web?`. Está en ${new URL(src).host}: pulsa para cargarla`:'. Abre también la imagen para verla');
  if(web)s.onclick=()=>{g.onerror=()=>{g.replaceWith(s);s.textContent=nm+'. No se pudo cargar'};g.src=src;s.replaceWith(g)};
  g.replaceWith(s)}
 if(pie.lista.length){const s=document.createElement('section');s.className='notes';s.innerHTML='<ol>'+limpio(pie.lista.map(m=>`<li data-k="${esc(m.clave)}">${marked.parseInline(m.texto)}</li>`).join(''))+'</ol>';D.append(s)}
 if(!D.textContent.trim())D.innerHTML='<p class="empty">Este documento está vacío. Pulsa Editar para escribir.</p>';
 heads=[...D.querySelectorAll('h1,h2,h3')];
 $('toc').innerHTML=heads.map((h,i)=>h.tagName==='H1'?'':`<button data-i="${i}" class="l${h.tagName[1]}">${esc(h.textContent)}</button>`).join('');
 $('toch').hidden=!$('toc').innerHTML;
 const n=(D.innerText.match(/[\p{L}\p{N}]+/gu)||[]).length;
 $('name').textContent=d.n;document.title=d.n.replace(/\.\w+$/,'')+' · Mundum';const s=document.createElement('span');s.textContent=`${n.toLocaleString('es')} palabras, ${Math.max(1,Math.round(n/220))} min`;$('name').append(s);
 search();spy();dirty();
}
const changed=d=>d.o!==undefined&&d.t!==d.o;
function dirty(){$('save').hidden=!solo||!changed(st.docs[st.cur])}
function chrome(){
 B.dataset.look=st.look;B.dataset.mode=st.mode;
 const e=st.mode==='editar';S.hidden=$('tools').hidden=!e;
 for(const [id,v] of[['modes',st.mode],['looks',st.look]])for(const b of $(id).children)b.setAttribute('aria-pressed',b.dataset.v===v);
 D.style.fontSize=st.size?`calc(var(--size)*${st.look==='hoja'?.92:1} + ${st.size}px)`:'';
 $('docs').innerHTML=st.docs.map((d,i)=>`<button data-i="${i}" aria-current="${i===st.cur}">${esc(d.n)}</button>`).join('');
 try{localStorage.setItem('lector-aspecto',JSON.stringify({look:st.look,size:st.size}))}catch{}
}
function go(i){st.cur=i;S.value=st.docs[i].t;chrome();render();V.scrollTo({top:0,behavior:'instant'});S.scrollTop=0;if(innerWidth<=860)$('app').classList.add('closed')}
function setMode(m){st.mode=m;chrome();if(m==='editar'){S.focus({preventScroll:true})}}
function tick(i){const d=st.docs[st.cur];S.value=d.t=marcarTarea(d.t,i);render()}
let tt;function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,2600)}
function copy(t,m){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast(m),()=>toast('El navegador no permitió copiar'))}
/* Cada entrada es un File o un FileSystemFileHandle; con el segundo se puede guardar en el original */
async function load(list){
 const docs=[];let bad=0;
 for(const x of [...list]){let f,h;try{h=x.getFile?x:null;f=h?await h.getFile():x}catch{bad++;continue}
  if(f.type.startsWith('image/')){imgs[f.name.toLowerCase()]=URL.createObjectURL(f);continue}
  if(!/\.(md|markdown|mdown|mdx|txt)$/i.test(f.name)&&!/^text\//.test(f.type)){bad++;continue}
  const a=abrirTexto(await f.text());docs.push({n:f.name,...a,o:a.t,h,m:f.lastModified})}
 if(docs.length){st.docs.unshift(...docs);go(0)}else render();
 if(bad)toast('Solo se abren archivos Markdown, texto e imágenes');
}
async function pick(){
 if(!solo||!window.showOpenFilePicker)return $('file').click();
 try{load(await showOpenFilePicker({multiple:true,types:[{description:'Markdown, texto e imágenes',accept:{'text/markdown':['.md','.markdown','.mdown','.mdx'],'text/plain':['.txt'],'image/*':['.png','.jpg','.jpeg','.webp','.gif','.svg']}}]}))}catch(e){if(e.name!=='AbortError')$('file').click()}
}
async function save(){
 const d=st.docs[st.cur],data=cerrarTexto(d),text=d.t;if(!solo)return;
 try{
  if(!d.h&&window.showSaveFilePicker){d.h=await showSaveFilePicker({suggestedName:d.n,types:[{description:'Markdown',accept:{'text/markdown':['.md']}}]});d.m=null}
  if(d.h){
   if(d.m&&(await d.h.getFile()).lastModified!==d.m&&!confirm(`«${d.n}» ha cambiado en el disco desde que lo abriste. ¿Reemplazarlo por tu versión?`))return;
   const w=await d.h.createWritable();await w.write(data);await w.close();const f=await d.h.getFile();d.m=f.lastModified;d.n=f.name;toast('Guardado');
  }else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/markdown'}));a.download=d.n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9e3);toast('Descargado con tus cambios')}
  d.o=text;chrome();render();
 }catch(e){if(e.name!=='AbortError')toast('No se pudo guardar. Tu texto sigue aquí')}
}
async function rich(){
 const c=D.cloneNode(true);c.querySelectorAll('button').forEach(b=>b.remove());c.querySelectorAll('li.task input').forEach(x=>x.replaceWith(x.checked?'☑ ':'☐ '));
 try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([c.innerHTML],{type:'text/html'}),'text/plain':new Blob([D.innerText],{type:'text/plain'})})]);toast('Copiado con formato')}catch{toast('El navegador no permitió copiar con formato')}
}
function search(){
 const q=$('find').value.trim().toLowerCase();hits=[];at=0;if(!window.Highlight){$('hits').hidden=!q;$('hits').textContent='Este navegador no permite buscar aquí';return}
 CSS.highlights.clear();$('hits').hidden=!q;if(!q)return;
 const w=document.createTreeWalker(D,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const s=n.data.toLowerCase();let i=-1;while((i=s.indexOf(q,i+1))>=0&&i+q.length<=n.length){const r=new Range;r.setStart(n,i);r.setEnd(n,i+q.length);hits.push(r)}}
 CSS.highlights.set('hit',new Highlight(...hits));jump(0,false)}
function jump(i,move=true){if(!hits.length){$('hits').textContent='Sin resultados';return}at=(i+hits.length)%hits.length;const h=new Highlight(hits[at]);h.priority=1;CSS.highlights.set('now',h);$('hits').textContent=`${at+1} de ${hits.length}. Intro para el siguiente`;
 if(move)V.scrollTo({top:V.scrollTop+hits[at].getBoundingClientRect().top-V.getBoundingClientRect().top-V.clientHeight/3})}
function spy(){const y=V.getBoundingClientRect().top+90;let k=-1;heads.forEach((h,i)=>{if(h.getBoundingClientRect().top<y)k=i});for(const b of $('toc').children)b.classList.toggle('on',+b.dataset.i===k)}

const T=[['Negrita','<b>N</b>','**','**'],['Cursiva','<i>K</i>','*','*'],['Resaltar','<mark>Resaltar</mark>','==','=='],['Título','Título','\n## ',''],['Lista','Lista','\n- ',''],['Tarea','Tarea','\n- [ ] ',''],['Cita','Cita','\n> ',''],['Enlace','Enlace','[','](https://)'],['Código','Código','`','`'],['Tabla','Tabla','\n\n| Columna | Columna |\n|---|---|\n| ',' |  |\n']];
$('tools').innerHTML=T.map((t,i)=>`<button data-i="${i}" title="${t[0]}" aria-label="${t[0]}">${t[1]}</button>`).join('');
function put(i){let[,,a,b]=T[i];const s=S.selectionStart,e=S.selectionEnd,x=S.value.slice(s,e);S.focus();if(a[0]==='\n'&&!b){const l=S.value.lastIndexOf('\n',s-1)+1;S.setSelectionRange(l,l);document.execCommand('insertText',false,a.slice(1));S.setSelectionRange(s+a.length-1,e+a.length-1);return}
 document.execCommand('insertText',false,a+x+b);S.setSelectionRange(s+a.length,s+a.length+x.length)}

$('tools').onmousedown=e=>e.preventDefault();
$('tools').onclick=e=>{const b=e.target.closest('button');if(b)put(+b.dataset.i)};
S.oninput=()=>{st.docs[st.cur].t=S.value;clearTimeout(timer);timer=setTimeout(render,120)};
S.onscroll=()=>{const m=S.scrollHeight-S.clientHeight;if(m>0&&V.offsetParent)V.scrollTo({top:S.scrollTop/m*(V.scrollHeight-V.clientHeight),behavior:'instant'})};
V.onscroll=spy;
$('open').onclick=pick;$('save').onclick=save;$('print').onclick=()=>{pop(false);print()};$('rich').onclick=rich;$('print').hidden=!solo;
$('file').onchange=e=>{load(e.target.files);e.target.value=''};
$('new').onclick=()=>{st.docs.unshift({n:'Sin título.md',t:'# ',o:''});go(0);setMode('editar');S.setSelectionRange(2,2)};
$('docs').onclick=e=>{const b=e.target.closest('button');if(b)go(+b.dataset.i)};
$('toc').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(innerWidth<=860){$('app').classList.add('closed');if(st.mode==='editar')setMode('leer')}heads[+b.dataset.i].scrollIntoView()};
$('menu').onclick=()=>$('app').classList.toggle('closed');
document.querySelector('main').addEventListener('pointerdown',e=>{if(innerWidth<=860&&!e.target.closest('#menu'))$('app').classList.add('closed')});
$('modes').onclick=e=>{if(e.target.dataset.v)setMode(e.target.dataset.v)};
$('looks').onclick=e=>{if(e.target.dataset.v){st.look=e.target.dataset.v;chrome()}};
$('less').onclick=()=>{st.size=Math.max(-3,st.size-1);chrome()};$('more').onclick=()=>{st.size=Math.min(8,st.size+1);chrome()};
$('copy').onclick=()=>copy(st.docs[st.cur].t,'Markdown copiado');
const pop=o=>{$('pop').hidden=!o;$('aa').setAttribute('aria-expanded',o)};
$('aa').onclick=()=>pop($('pop').hidden);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#pop,#aa'))pop(false)});
$('find').oninput=search;$('find').onkeydown=e=>{if(e.key==='Enter')jump(at+(e.shiftKey?-1:hits.length&&V.dataset.q===$('find').value?1:0)),V.dataset.q=$('find').value};
D.addEventListener('click',e=>{const a=e.target.closest('a');if(!a)return;const h=a.getAttribute('href')||'';
 if(a.classList.contains('wiki')){const[to,sec]=a.dataset.to.split('#'),i=to?st.docs.findIndex(d=>base(d.n)===base(to)):st.cur;if(i<0)return toast(`«${to}» no está abierto`);if(i!==st.cur)go(i);if(sec)heads.find(x=>slug(x.textContent)===slug(sec))?.scrollIntoView()}
 else if(h.startsWith('#')){e.preventDefault();let k=h.slice(1);try{k=decodeURIComponent(k)}catch{}(k.startsWith('nota-')?[...D.querySelectorAll('.notes li')].find(x=>x.dataset.k===k.slice(5)):[...D.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(x=>slug(x.textContent)===k))?.scrollIntoView()}
 else if(/^https?:/.test(h)){a.target='_blank';a.rel='noopener'}
 else if(!/^mailto:|^tel:/.test(h)){e.preventDefault();let k=h.split('#')[0];try{k=decodeURIComponent(k)}catch{}const i=st.docs.findIndex(d=>base(d.n)===base(k));i<0?toast(`«${k}» no está abierto`):go(i)}});
D.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.wiki'))e.target.click()});
let deep=0;const hasF=e=>e.dataTransfer?.types.includes('Files');
addEventListener('dragenter',e=>{if(hasF(e)){deep++;$('drop').hidden=false}});
addEventListener('dragleave',e=>{if(hasF(e)&&--deep<=0){deep=0;$('drop').hidden=true}});
addEventListener('dragover',e=>{if(hasF(e))e.preventDefault()});
addEventListener('drop',e=>{if(!hasF(e))return;e.preventDefault();deep=0;$('drop').hidden=true;
 const files=[...e.dataTransfer.files],hs=solo&&[...e.dataTransfer.items].filter(i=>i.kind==='file').map(i=>i.getAsFileSystemHandle?.());
 Promise.all(hs||[]).then(a=>load(a.length&&a.every(h=>h?.kind==='file')?a:files),()=>load(files))});
addEventListener('paste',e=>{if(e.target.matches?.('input,textarea'))return;const t=e.clipboardData.getData('text/plain');if(t.trim()){st.docs.unshift({n:'Texto pegado.md',t:abrirTexto(t).t,o:''});go(0)}});
addEventListener('keydown',e=>{if(e.key==='Escape'){pop(false);return}if(!(e.metaKey||e.ctrlKey)||e.altKey)return;const k=e.key.toLowerCase();
 if(k==='e'){e.preventDefault();setMode(st.mode==='leer'?'editar':'leer')}else if(k==='o'){e.preventDefault();pick()}else if(k==='s'){e.preventDefault();save()}else if(k==='f'&&solo){e.preventDefault();$('app').classList.remove('closed');$('find').focus()}else if(e.target===S&&(k==='b'||k==='i')){e.preventDefault();put(k==='b'?0:1)}});
addEventListener('beforeunload',e=>{if(solo&&st.docs.some(changed))e.preventDefault()});
if(solo&&window.launchQueue)launchQueue.setConsumer(p=>{if(p.files?.length)load(p.files)});
if(solo&&'serviceWorker'in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(()=>{});
const start=d=>{if(d?.docs?.length)st={...st,...d};if(innerWidth<=860)$('app').classList.add('closed');go(Math.min(st.cur,st.docs.length-1))};
start();
}
