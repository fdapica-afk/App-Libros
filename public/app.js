import{vestir,epoca}from'./epoca.js';
import{propuestas}from'./proximos.js';
import{resumen,ritmo,imagen}from'./lectura.js';
import{norm,sameBook,sagaTyped,changes}from'./libros.js';
import{juntos,colocar}from'./baldas.js';
const $=i=>document.getElementById(i), esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const PAL=[['#f2b632','#2b1d00'],['#d8432b','#fff'],['#f4efe2','#17343a'],['#28356f','#fff'],['#ef8fa3','#3a0a16'],['#7fc4c9','#06282d'],['#7a2946','#fff'],['#e8743b','#2a0d00']];
const PRIO={3:['Me encantaría','Le encantaría'],1:['Sin prisa','Sin prisa']};
const READ={reading:'Leyendo',read:'Leído'};
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const nice=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('es',{day:'numeric',month:'long',...(y!==new Date().getFullYear()?{year:'numeric'}:{})})};
const ED={normal:'Edición normal',especial:'Edición especial',bolsillo:'Bolsillo'};
let ro=false,claims=[],dates=[],lib='',key='',giving=null,hits=[],pic={src:'',blob:null},books=[],sagas=[],ready=false,tab='have',editing=null,editSaga=null,armed=false,shown=200,undoFn=null,tt;
const open=new Set();
const sagaOf=b=>b.sagaId?sagas.find(s=>s.id===b.sagaId):null;
const col=k=>PAL[[...fold(k)].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7)%PAL.length];
const groupOf=b=>sagaOf(b)?'s:'+b.sagaId:'b:'+b.id;
const colOf=b=>{const s=sagaOf(b);return paint.get(b.id||s?groupOf(b):'')||col(s?s.name:(b.title||'')+(b.author||''))};
// Los colores se alternan en la estantería. Cada saga tiene uno solo, el mismo en todas las pestañas,
// y nunca el de los libros que tiene al lado.
let paint=new Map(),filters=false,view='covers';
function repaint(){const lists=[...['have','want'].map(t=>sorted(books.filter(b=>b.status===t),t).map(groupOf)),[...sagas].sort((a,b)=>by(a.name,b.name)).map(s=>'s:'+s.id)],near=new Map();
  for(const l of lists)l.forEach((g,i)=>{const n=near.get(g)||new Set();near.set(g,n);for(const x of[l[i-1],l[i+1]])if(x&&x!==g)n.add(x)});
  paint=new Map();let last=-1;
  for(const[g,n]of near){const used=new Set([...n].map(x=>paint.get(x))),turn=PAL.map((_,i)=>(last+1+i)%PAL.length);last=turn.find(i=>!used.has(PAL[i]))??turn[0];paint.set(g,PAL[last])}}
const okCover=u=>/^(https:\/\/(books\.google\.com|covers\.openlibrary\.org)\/|\/api\/covers\/)/.test(u||'')?u:'';
const imgSrc=u=>/^https:/.test(u)?'/api/img?u='+encodeURIComponent(u):u;
const cover=b=>okCover(b.cover)?`<img class="cov" loading="lazy" referrerpolicy="no-referrer" src="${esc(imgSrc(b.cover))}" alt="Portada de ${esc(nameOf(b))}" style="${css(b)}">`:`<span class="cov" aria-hidden="true" style="${css(b)}">${esc(nameOf(b))}</span>`;
const itemKey=b=>sagaOf(b)?`s:${b.sagaId}:${b.vol}`:`b:${b.id}`;
const claimOf=k=>claims.find(c=>c.item===k);
const STATE={bought:'Ya comprado',share:'A medias',given:'Entregado'};
const pending=()=>claims.filter(c=>c.state!=='given');
const giftBtn=(k,t)=>{if(!ro)return '';const c=claimOf(k);return c?`<span class="res who">${c.state==='given'?'Lo regaló':'Lo regala'} ${esc(c.who)}${STATE[c.state]?`<small>${STATE[c.state]}</small>`:''}${c.note?`<small>${esc(c.note)}</small>`:''}</span><button data-edit="${esc(k)}" data-t="${esc(t)}" aria-label="Cambiar la reserva de ${esc(t)}">Cambiar</button><button data-free="${esc(k)}" aria-label="Quitar la reserva de ${esc(t)}">Quitar</button>`:`<button class="main" data-give="${esc(k)}" data-t="${esc(t)}" aria-label="Regalar ${esc(t)}">Lo regalo yo</button>`};
// Solo en la vista de regalos. Los precios se ven en cada tienda.
const shops=(b,t)=>{if(!ro)return '';const s=b&&sagaOf(b),q=encodeURIComponent([b?.title||t.replace(/, tomo/,''),b?.author||s?.author].filter(Boolean).join(' ')),i=(b?.isbn||'').replace(/[^\dXx]/g,''),L=[[/^(\d{13}|\d{9}[\dXx])$/.test(i)?'Edición apuntada, en Todos tus libros':'',`https://www.todostuslibros.com/busquedas?keyword=${i}`],['Todos tus libros',`https://www.todostuslibros.com/busquedas?keyword=${q}`],['Amazon',`https://www.amazon.es/s?k=${q}&i=stripbooks`]].filter(l=>l[0]);
  return `<details class="shops"><summary>Dónde comprarlo</summary>${b&&b.edition!=='normal'?`<p>Fíjate en la edición: la quiere ${b.edition==='especial'?'especial':'de bolsillo'}.</p>`:''}${L.map(([n,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${n}</a>`).join('')}</details>`};
const css=b=>{const c=colOf(b);return `--c:${c[0]};--t:${c[1]};--c2:${c[0]=='#28356f'||c[0]=='#7a2946'?'#a9b6f0':c[0]}`};
const nameOf=b=>b.title||(sagaOf(b)?`${sagaOf(b).name}, tomo ${num(b.vol)}`:'Sin título');
const num=n=>String(n??'');
const by=(a,b)=>a.localeCompare(b,'es',{numeric:true,sensitivity:'base'});
const slots=s=>{const m=new Map();for(let i=1;i<=Math.min(s.total||0,300);i++)m.set(i,null);
  for(const b of books)if(b.sagaId===s.id&&b.vol!=null){const p=m.get(b.vol);if(!p||p.status!=='have')m.set(b.vol,b)}
  if(!s.total){const top=Math.floor(Math.max(0,...m.keys()));for(let i=1;i<=Math.min(top,300);i++)if(!m.has(i))m.set(i,null)}
  return [...m].sort((a,b)=>a[0]-b[0])};
const st=b=>b?b.status:'none';
// Próximos: libros que aún no se tienen y salen más adelante, o han salido en los últimos 30 días.
const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return day(d)};
const waits=b=>!!b&&b.status!=='have'&&!!b.release&&b.release>day();
const soon=()=>books.filter(b=>b.status!=='have'&&b.release&&b.release>=ago(30)).sort((a,b)=>a.release<b.release?-1:a.release>b.release?1:by(nameOf(a),nameOf(b)));
const until=d=>{const[y,m,x]=d.split('-').map(Number),n=new Date();return Math.round((new Date(y,m-1,x)-new Date(n.getFullYear(),n.getMonth(),n.getDate()))/864e5)};
const inDays=n=>n===0?'hoy':n===1?'mañana':`dentro de ${n} días`;
// Fechas para regalar. Reyes sale siempre; las demás se añaden desde Regalos. Solo existen con el enlace de regalos.
const nextOf=f=>{if(!f.yearly)return f.day;const y=new Date().getFullYear(),d=y+f.day.slice(4);return d<day()?y+1+f.day.slice(4):d};
const feasts=()=>[{id:'',name:'Reyes',day:'2027-01-06',yearly:true},...dates].map(f=>({...f,next:nextOf(f)})).sort((a,b)=>a.next<b.next?-1:1);
const freeBy=d=>books.filter(b=>b.status==='want'&&!claimOf(itemKey(b))&&!(b.release&&b.release>d));
const countdown=f=>{const n=until(f.next),k=freeBy(f.next).length;return `<p><b>${n<0?`${esc(f.name)} ya ha pasado`:n===0?`Hoy: ${esc(f.name)}`:`${n===1?'Falta 1 día':`Faltan ${n} días`} para ${esc(f.name)}`}</b><small>${esc(nice(f.next))}${n<0?'':`. ${k===0?'No queda ningún deseo libre.':k===1?'Queda 1 deseo libre.':`Quedan ${k} deseos libres.`}`}</small></p>`};

function spine(b,vol,sid){const k=b?`data-b="${esc(b.id)}"`:`data-slot="${esc(sid)}|${vol}"`,s=st(b);
  const t=b&&b.title?b.title:s==='none'?'Falta':b&&sagaOf(b)?sagaOf(b).name:'';
  const state={have:'lo tengo',want:'lo quiero',none:'me falta'}[s];
  const pic=b&&okCover(b.cover);
  if(pic)return `<button class="face tomo ${s} ${esc(b.edition)}" ${k} style="${css(b)}" title="${esc(nameOf(b)+', '+state)}" aria-label="${esc(nameOf(b)+', '+state)}"><img class="cov" loading="lazy" referrerpolicy="no-referrer" src="${esc(imgSrc(pic))}" alt="${esc(nameOf(b))}" style="${css(b)}"><i>${esc(num(vol))}</i></button>`;
  return `<button class="spine ${s==='have'?'':s} ${b?esc(b.edition):''}" ${k} style="${b?css(b):''}" title="${esc((b?nameOf(b):'Tomo '+num(vol))+', '+state)}" aria-label="${esc((b?nameOf(b):'Tomo '+num(vol))+', '+state)}"><span>${esc(t)}</span>${vol!=null?`<i>${esc(num(vol))}</i>`:''}</button>`}

function sorted(list,t){const o=$(t==='want'?'sort-w':'sort').value,key=b=>{const s=sagaOf(b);return s?s.name+' '+String(b.vol??0).padStart(6,'0'):b.title||''};
  return list.sort((a,b)=>o==='new'?(b.created||0)-(a.created||0):(o==='author'?by(a.author||'~',b.author||'~'):o==='prio'?(b.prio||2)-(a.prio||2):0)||by(key(a),key(b)))}
function rows(){const q=fold($('q').value),e=$('f-ed').value,t=$('f-type').value,l=!ro&&tab==='have'?$('f-read').value:'';
  return sorted(books.filter(b=>b.status===tab&&(!e||b.edition===e)&&(!t||(t==='saga')===!!sagaOf(b))&&(!l||(l==='loan'?!!b.loan:l==='pend'?!b.read:b.read===l))&&(!q||fold([b.title,b.author,sagaOf(b)?.name,b.notes].join(' ')).includes(q))),tab)}
function sagaRows(){const q=fold($('q').value),f=$('f-saga').value;
  return sagas.map(s=>{const v=slots(s),miss=v.filter(x=>st(x[1])!=='have'),have=v.length-miss.length;return{s,v,miss,have,full:!!s.total&&!miss.length}})
  .filter(x=>(!f||(f==='full')===x.full)&&(!q||fold(x.s.name+' '+x.s.author+' '+x.v.map(y=>y[1]?.title||'').join(' ')).includes(q))).sort((a,b)=>by(a.s.name,b.s.name))}
const meta=b=>{const s=sagaOf(b);return [b.author,s?`Saga ${s.name}, tomo ${num(b.vol)}`:'Autoconclusivo',ED[b.edition],b.publisher].filter(Boolean).join(' · ')};

let thisYear=new Date().getFullYear();
function render(){const nowYear=new Date().getFullYear();if(nowYear!==thisYear){if(year===thisYear){year=nowYear;dated.clear()}thisYear=nowYear}repaint();DECO=vestir();
  for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===tab);
  for(const k of['have','want'])$('n-'+k).textContent=ready?books.filter(b=>b.status===k).length:'';
  $('n-sagas').textContent=ready?sagas.length:'';$('n-gifts').textContent=ready?pending().length:'';const Y=new Date().getFullYear(),offers=ro?[]:propose();$('n-year').textContent=ready?books.filter(b=>b.read==='read'&&b.readOn?.startsWith(Y)).length:'';
  const near=soon();$('n-soon').textContent=ready?near.length+offers.length:'';$('t-soon').hidden=ro&&!near.length;if(ro&&tab==='soon'&&!near.length)tab='want';
  const sg=tab==='sagas';const plain=tab==='have'||tab==='want',filtered=['q','f-ed','f-type','f-saga','f-read'].some(i=>$(i).value);
  $('bar').hidden=!ready||!(plain||sg);$('tools').hidden=$('bar').hidden||!(filters||filtered);$('b-filter').setAttribute('aria-expanded',!$('tools').hidden);$('views').hidden=!plain;$('lucky').hidden=tab!==(ro?'want':'have');
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b.dataset.view===view);
  const got=books.filter(b=>b.status==='have');$('sub').textContent=ready?`${got.length} ${got.length===1?'libro':'libros'}${!ro&&got.length?` · ${Math.round(got.filter(b=>b.read==='read').length/got.length*100)}% leído`:''}`:'';
  $('f-ed').hidden=$('f-type').hidden=sg;$('sort').hidden=$('f-read').hidden=tab!=='have';$('sort-w').hidden=tab!=='want';$('backup').hidden=!ready||tab==='year';$('f-saga').hidden=$('newsaga').hidden=!sg;
  $('sagalist').innerHTML=sagas.map(s=>`<option value="${esc(s.name)}">`).join('');
  $('authors').innerHTML=[...new Set([...books,...sagas].map(b=>b.author).filter(Boolean))].map(a=>`<option value="${esc(a)}">`).join('');
  const top=$('top');
  if(tab==='gifts')top.innerHTML='<p class="key">Lo que ya tiene quien lo regale. Cuando des un regalo, márcalo como entregado. Esta lista no aparece en el enlace de la persona que recibe los regalos.</p>';else if(tab==='soon')top.innerHTML='<p class="key">Libros que todavía no han salido, por fecha.</p>';else if(sg){top.innerHTML='<p class="key">Los tomos apagados son los que faltan. '+(ro?'':'Toca un tomo para editarlo.')+'</p>'}
  else top.innerHTML='';
  if(!ready){$('list').innerHTML='';return}
  const sc=[...document.querySelectorAll('.saga')].map(n=>[n.dataset.id,n.querySelector('.shelf')?.scrollLeft||0]);
  const act=document.activeElement?.dataset?.k;
  $('list').innerHTML=sg?sagaView():tab==='gifts'?giftView():tab==='soon'?soonView(offers):tab==='year'?yearView():(ro&&tab==='want'?nextFeast():'')+(view==='list'?bookView():caseView());
  for(const[i,l]of sc){const n=[...document.querySelectorAll('.saga')].find(n=>n.dataset.id===i)?.querySelector('.shelf');if(n)n.scrollLeft=l}
  if(act)[...document.querySelectorAll('[data-k]')].find(n=>n.dataset.k===act)?.focus({preventScroll:true});
}
const readWhen=b=>b.read==='read'&&b.readOn?(b.readOn.length===4?` en ${b.readOn}`:` el ${nice(b.readOn)}`):'';
const mine=b=>[[READ[b.read]&&READ[b.read]+readWhen(b),b.rating?`nota ${b.rating} de 5`:''].filter(Boolean).join(', ').replace(/^n/,'N'),b.review?`«${b.review}»`:''].filter(Boolean).map(t=>`<small>${esc(t)}</small>`).join('')+(b.loan?`<small class="love">Prestado a ${esc(b.loan.who)}${b.loan.since?` desde el ${esc(nice(b.loan.since))}`:''}</small>`:'');
// Librería: los libros de pie en baldas, con las portadas de frente. En «Estantería», de cada saga se ve
// la portada del primer tomo y los demás enseñan el lomo; en «Portadas», todos de frente.
let DECO=vestir();
const hash=k=>[...String(k)].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7);
const deco=i=>{const[n,w]=DECO[i%DECO.length];return `<img class="deco" src="deco/${n}.svg" width="${w}" alt="">`};
const balda=(x,cls='')=>`<div class="balda ${cls}"><div class="fila">${x}</div></div>`;
function standing(b,face,fw){const c=ro&&claimOf(itemKey(b)),h=hash(groupOf(b)),t=nameOf(b),label=esc([t,b.author,c?`${c.state==='given'?'lo regaló':'lo regala'} ${c.who}`:''].filter(Boolean).join(', ')),tie=c?'<em aria-hidden="true"></em>':'';
  if(face){const w=b.edition==='bolsillo'?Math.round(fw*.88):fw;return{w,html:`<button class="face ${esc(b.edition)}" data-one="${esc(b.id)}" style="${css(b)};width:${w}px;height:${Math.round(w*1.5)}px" aria-label="${label}" title="${esc(t)}">${okCover(b.cover)?`<img class="cov" loading="lazy" referrerpolicy="no-referrer" src="${esc(imgSrc(b.cover))}" alt="${esc(t)}" style="${css(b)}">`:`<span class="cov">${esc(t)}<small>${esc(b.author)}</small></span>`}${tie}</button>`}}
  const w=(b.edition==='especial'?42:b.edition==='bolsillo'?29:33)+h%6,tall=(b.edition==='especial'?172:b.edition==='bolsillo'?122:146)+h%5*4;
  return{w,html:`<button class="lomo f${h%4} ${esc(b.edition)}" data-one="${esc(b.id)}" style="${css(b)};width:${w}px;height:${tall}px" aria-label="${label}" title="${esc(t)}"><span>${esc(b.title||sagaOf(b)?.name||t)}</span>${sagaOf(b)?`<i>${esc(num(b.vol))}</i>`:''}${tie}</button>`}}
function caseView(){const r=rows();if(!r.length)return bookView()+balda(deco(0),'solo')+balda(deco(2)+deco(4),'solo');
  const W=$('list').clientWidth-12,all=view==='covers',per=Math.max(3,Math.floor(W/128)),fw=all?Math.floor((W-(per-1)*8)/per):Math.min(112,Math.floor(W/3.3)),gap=all?8:3;
  // Sin partir sagas: el reparto está en baldas.js. Los adornos van donde sobra sitio.
  const groups=juntos(r,groupOf,shown),seen=groups.reduce((n,g)=>n+g.length,0),packs=groups.map(g=>g.sort((a,b)=>(a.vol??0)-(b.vol??0)).map((b,i)=>standing(b,all||(!!okCover(b.cover)&&!i),fw)));let n=0;
  const rows_=colocar(packs,{ancho:W,hueco:gap,reserva:k=>k%(all?3:2)===(all?1:0)?DECO[k%DECO.length][1]+10:0}).map(({items,libre,adorno},k)=>{let x=items.map(i=>i.html).join('');if(adorno&&libre>=DECO[n%DECO.length][1]+6){x=k%4===2?deco(n)+x:x+deco(n);n++}return balda(x)});
  while(rows_.length<3)rows_.push(balda(deco(n++),'solo'));
  return `<div class="case ${all?'all':''}">${rows_.join('')}</div>${r.length>seen?`<p style="padding-top:16px"><button data-more>Ver más (${r.length-seen})</button></p>`:''}`}
let caseW=0;addEventListener('resize',()=>{if(ready&&innerWidth!==caseW&&!document.querySelector('dialog[open]')){caseW=innerWidth;render()}});
function openOne(b){synLong='';$('o-body').innerHTML=card(b,true);$('o-syn').innerHTML=synBox(b);$('d-one').showModal();loadSyn(b)}
function bookView(){const r=rows();
  if(!r.length)return books.some(b=>b.status===tab)?'<div class="empty"><h2>Nada coincide</h2><p>Prueba con otra búsqueda o quita los filtros.</p><button data-clear>Quitar filtros</button></div>'
   :tab==='have'?'<div class="empty"><h2>La estantería está vacía</h2><p class="own">Añade tu primer libro, o crea una saga y marca de una vez los tomos que tienes.</p><div class="foot"><button class="main own" data-new>Añadir libro</button><button data-news class="own">Nueva saga</button></div></div>'
   :'<div class="empty"><h2>Aún no hay ningún libro en la lista de deseos</h2><p class="own">Apunta aquí los que te gustaría comprar. Cuando los tengas, pasan a tu estantería con un toque.</p><button class="main own" data-new>Añadir un libro que quiero</button></div>';
  return `<ul>${r.slice(0,shown).map(card).join('')}</ul>${r.length>shown?`<p style="padding-top:16px"><button data-more>Ver más (${r.length-shown})</button></p>`:''}`}
// Sinopsis: la escrita en el libro o la que encuentre el servidor. Se pide al abrirla, no antes.
const syns=new Map(),synKey=b=>[b.id,b.title,b.author,b.vol,b.sagaId].join('|');let synLong='';
const synText=b=>{if(b.description)return `<p>${esc(b.description)}</p>`;const s=syns.get(synKey(b));
  if(!s||s.wait)return '<p class="hush">Buscando la sinopsis…</p>';
  if(s.err)return `<p class="hush">No se ha podido cargar la sinopsis.</p><button data-synagain="${esc(b.id)}">Reintentar</button>`;
  return s.text?`${s.lang==='es'?'':'<p class="hush">Solo la hemos encontrado en inglés.</p>'}<p lang="${s.lang==='es'?'es':'en'}">${esc(s.text)}</p>`:`<p class="hush">${ro?'No hemos encontrado la sinopsis de este libro.':'No hemos encontrado la sinopsis. Puedes escribirla en Editar, dentro de «Editorial, ISBN y sinopsis».'}</p>`};
const synLine=b=>`<details class="syn" data-d="syn-${esc(b.id)}" ${open.has('syn-'+b.id)?'open':''}><summary>Sinopsis</summary><div data-syn="${esc(b.id)}">${synText(b)}</div></details>`;
const synBox=b=>`<section class="synbox"><h3>Sinopsis</h3><div class="syntext ${synLong===b.id?'':'cut'}" data-syn="${esc(b.id)}">${synText(b)}</div><button data-synall="${esc(b.id)}" hidden>Leer entera</button></section>`;
function synFit(){for(const x of document.querySelectorAll('.syntext')){const more=x.nextElementSibling;more.hidden=!(x.classList.contains('cut')&&x.scrollHeight>x.clientHeight+4)}}
async function loadSyn(b){const k=synKey(b),s=syns.get(k);if(b.description||s&&!s.err)return synFit();
  const draw=()=>{for(const x of document.querySelectorAll('[data-syn]'))if(x.dataset.syn===b.id)x.innerHTML=synText(b);synFit()};
  syns.set(k,{wait:true});draw();try{syns.set(k,await api('/synopsis/'+b.id))}catch{syns.set(k,{err:true})}draw()}
const card=(b,one)=>{const tab=b.status;return `<li class="row">${cover(b)}<div class="info"><strong>${esc(nameOf(b))}</strong><small>${esc(meta(b))}</small>${tab==='want'&&PRIO[b.prio]?`<small class="${b.prio===3?'love':''}">${PRIO[b.prio][ro?1:0]}</small>`:''}${tab==='have'?mine(b):''}${waits(b)?`<small class="love">Sale el ${esc(nice(b.release))}</small>`:''}${b.notes?`<small>${esc(b.notes)}</small>`:''}${one===true?'':synLine(b)}${tab==='want'?shops(b,nameOf(b)):''}</div><div class="acts">${tab==='have'&&b.loan?`<button class="own" data-back="${esc(b.id)}" aria-label="${esc(nameOf(b))}: ya me lo han devuelto">Ya me lo han devuelto</button>`:''}${tab==='have'&&b.read!=='read'?`<button class="own" data-done="${esc(b.id)}" aria-label="Marcar ${esc(nameOf(b))} como leído">Ya lo he leído</button>`:''}${tab==='want'?giftBtn(itemKey(b),nameOf(b)):''}${tab==='want'?`<button class="own" data-got="${esc(b.id)}">Ya lo tengo</button>`:''}<button class="own" data-b="${esc(b.id)}" aria-label="Editar ${esc(nameOf(b))}">Editar</button></div></li>`};
const nextFeast=()=>{const f=feasts().find(f=>until(f.next)>=0);return f&&books.some(b=>b.status==='want')?`<div class="feast">${countdown(f)}</div>`:''};
const feastList=()=>`<section class="feasts"><h2>Fechas especiales</h2>${feasts().map(f=>`<div class="feast">${countdown(f)}${f.id?`<button data-date="${esc(f.id)}" aria-label="Cambiar ${esc(f.name)}">Cambiar</button>`:''}</div>`).join('')}<button data-date="">Añadir una fecha</button></section>`;
// Tomos anunciados de las sagas de esta biblioteca que aún no están apuntados con su fecha.
let releases=[];fetch('lanzamientos.json').then(r=>r.json()).then(l=>{releases=l;if(ready&&!document.querySelector('dialog[open]'))render()}).catch(()=>{});
const hiddenOffers=()=>(store('ocultos:'+lib)||'').split('|').filter(Boolean);
const propose=()=>ready?propuestas(releases,sagas,books,day(),hiddenOffers()):[];
const offerList=o=>o.length?`<section class="offers"><h2>De tus sagas</h2><p>Tomos ya anunciados en español. La editorial puede cambiar la fecha.</p><ul>${o.map(x=>`<li class="row">${cover(x.book?.cover?x.book:{title:x.titulo,author:x.autor,sagaId:x.s.id,vol:x.tomo})}<div class="info"><strong>${esc(x.titulo)}</strong><small class="love">${esc(nice(x.dia))}, ${inDays(until(x.dia))}</small><small>${esc(`${x.s.name}, tomo ${num(x.tomo)}`)}${x.book?.release?`. Tenías apuntado el ${esc(nice(x.book.release))}`:''}</small></div><div class="acts">${x.book?.status==='want'?`<button class="main" data-offer="${esc(x.clave)}">Apuntar la fecha</button>`:`<button class="main" data-offer="${esc(x.clave)}" data-as="want">Lo quiero</button><button data-offer="${esc(x.clave)}" data-as="none">Solo apuntar la fecha</button>`}<button data-nooffer="${esc(x.clave)}" aria-label="Ocultar ${esc(x.titulo)}">Ocultar</button></div></li>`).join('')}</ul></section>`:'';
async function takeOffer(k,as){const x=propose().find(o=>o.clave===k);if(!x||busy||!can())return;busy=true;let good=true;
  try{const s=sagas.find(y=>y.id===x.s.id),n=Math.floor(x.tomo),grown=s.total&&s.total<n;if(grown)good=await put('sagas',s.id,{...strip(s),total:n});
    const b=x.book,id=b?.id||nid(),d=b?{...strip(b),status:as||b.status,title:b.title||x.titulo,release:x.dia}:{title:x.titulo,author:x.autor,status:as||'none',edition:'normal',sagaId:s.id,vol:x.tomo,notes:'',release:x.dia,cover:null,created:Date.now()};
    if(good&&await put('books',id,d))toast(d.status==='want'?'Apuntado en «Quiero» con su fecha.':'Fecha apuntada.',async()=>{const back=await(b?put('books',id,strip(b)):del('books',id)),cur=sagas.find(y=>y.id===s.id);if(back&&grown&&cur?.total===n)await put('sagas',s.id,{...strip(cur),total:s.total})})}finally{busy=false}}
function soonView(o){const r=soon(),add='<button class="main own" data-newsoon>Añadir próximo lanzamiento</button>';
  if(!r.length&&o.length)return offerList(o)+`<p style="padding-top:16px">${add}</p>`;
  if(!r.length)return `<div class="empty"><h2>No hay lanzamientos apuntados</h2><p>Añade un libro que aún no ha salido y pon su fecha. Aquí verás cuánto falta.</p>${add}</div>`;
  return offerList(o)+(o.length?'<h2>Apuntados</h2>':'')+`<ul>${r.map(b=>{const n=until(b.release);return `<li class="row">${cover(b)}<div class="info"><strong>${esc(nameOf(b))}</strong><small class="love">${n<=0?`Ya ha salido, el ${esc(nice(b.release))}`:`${esc(nice(b.release))}, ${inDays(n)}`}</small><small>${esc(meta(b))}</small></div><div class="acts">${giftBtn(itemKey(b),nameOf(b))}<button class="own" data-got="${esc(b.id)}">Ya lo tengo</button><button class="own" data-b="${esc(b.id)}" aria-label="Editar ${esc(nameOf(b))}">Editar</button></div></li>`}).join('')}</ul><p style="padding-top:16px">${add}</p>`}
const giftView=()=>feastList()+'<h2>Reservas</h2>'+claimView();
function claimView(){if(!claims.length)return '<div class="empty"><h2>Nadie ha reservado nada todavía</h2><p>Entra en Quiero o en Sagas y pulsa «Lo regalo yo» en el libro que vayas a comprar.</p></div>';
  const all=[...claims].sort((a,b)=>b.created-a.created),wait=all.filter(c=>c.state!=='given'),given=all.filter(c=>c.state==='given');
  return (wait.length?claimRows(wait):'<p>No queda ningún regalo por entregar.</p>')+(given.length?`<details class="given" data-d="given" ${open.has('given')?'open':''}><summary>Entregados (${given.length})</summary>${claimRows(given)}</details>`:'')}
// La reserva sigue, pero el libro (o su saga) ya no está en la biblioteca.
const gone=(c,b)=>!b&&!(c.item[0]==='s'&&sagas.some(s=>s.id===c.item.split(':')[1]));
function claimRows(list){return `<ul>${list.map(c=>{const b=books.find(b=>itemKey(b)===c.item),t=b?nameOf(b):c.title||'Libro';return `<li class="row">${cover(b||{title:t})}<div class="info"><strong>${esc(t)}</strong><small>${esc(b?meta(b):'')}</small>${b?.status==='have'?'<small class="res">Ya lo tiene en su estantería</small>':gone(c,b)&&c.state!=='given'?'<small class="res">Lo ha quitado de su lista. Pregunta antes de comprarlo.</small>':''}${b?.status==='have'?'':c.state==='given'?'':shops(b,t)}</div><div class="acts">${giftBtn(c.item,t)}${c.state==='given'?`<button data-given="${esc(c.item)}" data-to="">Aún no está entregado</button>`:`<button class="main" data-given="${esc(c.item)}" data-to="given" aria-label="Marcar ${esc(t)} como entregado">Entregado</button>`}</div></li>`}).join('')}</ul>`}
// Mi año: reto y resumen. Solo con el enlace de quien gestiona la biblioteca.
let goals={},year=new Date().getFullYear(),shot=null;const dated=new Set();
const undated=()=>books.filter(b=>b.status!=='none'&&b.read==='read'&&!b.readOn).sort((a,b)=>by(nameOf(a),nameOf(b)));
function yearView(){const now=new Date().getFullYear(),r=resumen(books,sagas,year),n=r.read.length,g=goals[year],un=year<=now?undated():[],first=Math.min(now,...books.map(b=>+(b.readOn||'').slice(0,4)||now)),top=Math.max(...r.months),M=['E','F','M','A','M','J','J','A','S','O','N','D'],L=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const goal=g?`<div class="reto" aria-hidden="true">${Array.from({length:Math.min(g,60)},(_,i)=>{const on=i<Math.round(n*Math.min(g,60)/g),c=PAL[i%PAL.length][0];return `<i class="${on?'on':''}" style="--c:${c};height:${40+i*7%5*4}px"></i>`}).join('')}</div><p class="big"><b>${n}</b> de ${g} libros</p><p>${esc(ritmo(n,g,year))}</p><button data-goal>Cambiar reto</button>`:`<p>${year<now?'Ese año no tuvo reto.':'Ponte una meta de libros y mira cómo se va llenando la balda.'}</p>${year<now?'':'<button class="main" data-goal>Poner una meta</button>'}`;
  return `<div class="ynav"><button data-year="${year-1}" ${year<=first-1?'disabled':''} aria-label="Año anterior">‹</button><h2>${year}</h2><button data-year="${year+1}" ${year>now?'disabled':''} aria-label="Año siguiente">›</button></div>
  <section class="saga"><h3>Reto de lectura</h3>${goal}</section>
  ${un.length?`<details class="saga undated" data-d="undated" ${open.has('undated')?'open':''}><summary>${un.length===1?'Hay 1 libro leído':`Hay ${un.length} libros leídos`} sin fecha</summary><p>Toca los que leíste en ${year} para que cuenten.</p><div class="chips" role="group" aria-label="Libros leídos sin fecha">${un.map(b=>`<button data-undated="${esc(b.id)}" aria-pressed="${dated.has(b.id)}">${esc(nameOf(b))}</button>`).join('')}</div><button class="main" data-setyear ${un.some(b=>dated.has(b.id))?'':'disabled'}>Los leí en ${year}</button></details>`:''}
  ${year>now?'':`<section class="saga"><h3>Resumen de ${year}</h3>${n?`<p class="big"><b>${n}</b> ${n===1?'libro leído':'libros leídos'}</p>
  ${top?`<div class="months" role="img" aria-label="${esc(r.months.map((v,i)=>v?`${L[i]}: ${v}`:'').filter(Boolean).join(', '))}">${r.months.map((v,i)=>`<span><b>${v||''}</b><i style="height:${Math.round(v/top*70)}px"></i>${M[i]}</span>`).join('')}</div>`:''}
  ${r.author?`<p>Más leído: <b>${esc(r.author.name)}</b>, ${r.author.n} libros.</p>`:''}${r.done.length?`<p>${r.done.length===1?'Saga terminada':'Sagas terminadas'}: <b>${r.done.map(s=>esc(s.name)).join(', ')}</b>.</p>`:''}
  ${r.best.length?`<h4>Tus favoritos</h4><div class="favs">${r.best.map(b=>`<button class="face" data-one="${esc(b.id)}" style="${css(b)}" aria-label="${esc(nameOf(b))}, nota ${b.rating} de 5">${cover(b)}<i>${b.rating}</i></button>`).join('')}</div>`:'<p>Ponles nota a tus lecturas y aquí saldrán tus favoritas.</p>'}
  <button class="main" data-picture>Crear imagen para compartir</button>`:'<p>Cuando marques un libro como leído, aparecerá aquí con su fecha.</p>'}</section>`}`}
async function picture(){const r=resumen(books,sagas,year),pick=[...r.best,...r.read.filter(b=>!r.best.includes(b)).sort((a,b)=>!!okCover(b.cover)-!!okCover(a.cover))].slice(0,6).map(b=>({title:nameOf(b),src:okCover(b.cover)?imgSrc(b.cover):'',color:colOf(b)}));
  shot=null;$('i-img').hidden=$('i-share').hidden=$('i-save').hidden=true;$('i-msg').textContent='Preparando la imagen…';$('d-pic').showModal();
  try{const b=await imagen({year,r,goal:goals[year],epoca:epoca(),books:pick});if(!$('d-pic').open)return;shot=new File([b],`mi-${year}-en-libros.jpg`,{type:'image/jpeg'});
    URL.revokeObjectURL($('i-img').src);$('i-img').src=URL.createObjectURL(b);$('i-img').alt=`Mi ${year} en libros: ${r.read.length} leídos`;$('i-img').hidden=$('i-save').hidden=false;$('i-share').hidden=!navigator.canShare?.({files:[shot]});$('i-msg').textContent='No lleva tu nombre ni tus comentarios.'}
  catch(e){$('i-msg').textContent='No se ha podido crear la imagen. Inténtalo de nuevo.'}}
$('i-share').onclick=()=>shot&&navigator.share({files:[shot]}).catch(()=>{});
$('i-save').onclick=()=>shot&&give(shot.name,shot.type,shot);
function openGoal(){$('m-h').textContent=`Reto de lectura de ${year}`;$('m-n').value=goals[year]||'';$('m-del').hidden=!goals[year];$('m-err').hidden=true;$('d-goal').showModal()}
async function setGoal(y,n){await api('/goals/'+y,'PUT',{n});if(n)goals[y]=n;else delete goals[y];render()}
$('f-goal').addEventListener('submit',async e=>{e.preventDefault();if(busy||!can())return;const n=+$('m-n').value.trim();if(!Number.isInteger(n)||n<1||n>999)return err('m-err','Escribe un número entre 1 y 999.');busy=true;
  try{await setGoal(year,n);$('d-goal').close();toast('Reto guardado.')}catch(x){err('m-err',x.message)}finally{busy=false}});
$('m-del').onclick=async()=>{const was=goals[year],y=year;if(busy||!was)return;busy=true;try{await setGoal(y,null);$('d-goal').close();toast('Reto quitado.',()=>setGoal(y,was).catch(x=>toast(x.message)))}catch(x){err('m-err',x.message)}finally{busy=false}};
async function dateAll(){const list=undated().filter(b=>dated.has(b.id)),y=String(year);if(!list.length||busy||!can())return;busy=true;const good=[];
  try{for(let i=0;i<list.length;i+=6)good.push(...(await Promise.all(list.slice(i,i+6).map(async b=>await put('books',b.id,{...strip(b),readOn:y})&&b))).filter(Boolean))}finally{busy=false}
  for(const b of good)dated.delete(b.id);render();if(good.length)toast(good.length===list.length?'Guardado.':'Algunos no se han podido guardar.',async()=>{for(const b of good)await put('books',b.id,strip(b))})}

// Selección múltiple: se tocan los tomos que se tienen y se guardan juntos. «picked» solo guarda lo que cambia.
const picked=new Map();
const chosen=(s,n,b)=>(st(b)==='have')!==!!picked.get(s.id)?.has(n);
function picker(s,v){const n=v.filter(([x,b])=>chosen(s,x,b)).length,ch=v.filter(([x])=>picked.get(s.id)?.has(x)).length;
  return `<div class="picker"><p>Toca los que tienes y pulsa Guardar.</p><div class="chips" role="group" aria-label="Tomos que tienes">${v.map(([x,b])=>`<button data-pick="${esc(num(x))}" aria-pressed="${chosen(s,x,b)}"><b>${esc(num(x))}</b>${b?.title?` ${esc(b.title)}`:''}</button>`).join('')}</div>
   <div class="foot"><button class="main" data-psave ${ch?'':'disabled'}>Guardar</button><button data-pall>Marcar todos</button></div><p role="status">${n===1?'1 marcado':`${n} marcados`} de ${v.length}${ch?', sin guardar':''}</p></div>
   <div class="each"><p>Para apuntar los que quieres, cambia cada tomo aquí:</p><button data-bulk>Quiero los que faltan</button></div>`}
function missText(miss,P){const w=miss.filter(x=>waits(x[1])),m=miss.filter(x=>!waits(x[1]));
  return [m.length?`${P} falta${m.length>1?'n':''} ${m.length>1?'los tomos':'el tomo'} <b>${m.map(x=>esc(num(x[0]))).join(', ')}</b>.`:'',...w.map(x=>`El tomo ${esc(num(x[0]))} sale el ${esc(nice(x[1].release))}.`)].filter(Boolean).join(' ')}
function sagaView(){const r=sagaRows();
  if(!r.length)return sagas.length?'<div class="empty"><h2>Nada coincide</h2><p>Prueba con otra búsqueda o quita los filtros.</p><button data-clear>Quitar filtros</button></div>':'<div class="empty"><h2>Todavía no hay sagas</h2><p class="own">Crea una con su número de tomos, marca los que tienes y verás los huecos de los que te faltan.</p><button class="main own" data-news>Nueva saga</button></div>';
  return r.map(({s,v,miss,have,full})=>{const id=esc(s.id);
   const P=ro?'Le':'Te',m=full?'Saga completa.':!v.length?(ro?'Aún no hay tomos apuntados.':'Edita la saga para indicar cuántos tomos tiene.'):miss.length?missText(miss,P):(ro?'Tiene todos los tomos apuntados.':'Tienes todos los tomos apuntados. Indica el total para saber si falta alguno.');
   return `<section class="saga" data-id="${id}"><div class="shead"><div><h3>${esc(s.name)}</h3><p>${esc([s.author,`${ro?'Tiene':'Tienes'} ${have}${s.total?` de ${v.length}`:', total sin indicar'}`].filter(Boolean).join(' · '))}</p></div><div class="acts own"><button data-comp="${id}" aria-label="Completar saga ${esc(s.name)}">Completar</button><button data-es="${id}" aria-label="Editar saga ${esc(s.name)}">Editar</button></div></div><p class="miss">${m}</p>
   ${v.length?`<div class="shelf">${v.map(([n,b])=>spine(b,n,s.id)).join('')}</div><details data-d="${id}" ${open.has(s.id)?'open':''}><summary>${ro?'Ver tomos':'Marcar tomos'}</summary>${ro?'':picker(s,v)}${v.map(([n,b])=>`<div class="vol"><span><b>${esc(num(n))}</b> ${esc(b?.title||'')}${b&&b.status!=='none'&&b.edition!=='normal'?` <small>(${esc(ED[b.edition])})</small>`:''}</span>${ro?`<span class="acts" style="flex:none">${{have:'Lo tiene',want:'Lo quiere',none:'Le falta'}[st(b)]} ${st(b)==='have'?'':giftBtn(`s:${s.id}:${n}`,b?.title||`${s.name}, tomo ${n}`)}</span>${st(b)==='have'?'':shops(b||{edition:'normal',sagaId:s.id,title:`${s.name} ${num(n)}`},`${s.name} ${num(n)}`)}`:''}<div class="seg own" role="group" aria-label="Tomo ${esc(num(n))}">${[['have','Tengo'],['want','Quiero'],['none','Falta']].map(([k,l])=>`<button data-k="${id}|${n}|${k}" aria-pressed="${st(b)===k}">${l}</button>`).join('')}</div></div>`).join('')}</details>`:''}</section>`}).join('')}

const strip=({id,...d})=>d;
async function api(path,method='GET',data){const blob=data instanceof Blob;let r;
  try{r=await fetch(`/api/lib/${lib}${path}`,{method,headers:{authorization:'Bearer '+key,...(data&&!blob?{'content-type':'application/json'}:{})},body:data?(blob?data:JSON.stringify(data)):undefined})}catch{throw new Error('Sin conexión. Comprueba tu internet e inténtalo de nuevo.')}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'Algo ha fallado. Inténtalo de nuevo.'),{status:r.status});return j}
const local=(c,id,d)=>{const f=a=>[...a.filter(x=>x.id!==id),...(d?[{...d,id}]:[])];if(c==='books')books=f(books);else sagas=f(sagas);render()};
let writes=0;
// De lo que ya existe se manda solo lo que cambia, para no pisar lo que se haga desde otro móvil.
async function save(c,id,d){writes++;try{const was=d&&(c==='books'?books:sagas).find(x=>x.id===id),r=await api(`/${c}/${id}`,!d?'DELETE':was?'PATCH':'PUT',was?changes(was,d):d);local(c,id,d&&(r.book||d));return true}catch(e){toast(e.message);return false}finally{writes--}}
const put=(c,id,d)=>save(c,id,d),del=(c,id)=>save(c,id,null);
const nid=()=>[...crypto.getRandomValues(new Uint8Array(10))].map(b=>b.toString(16).padStart(2,'0')).join('');
function toast(m,u){const t=$('toast');t.firstChild.textContent=m;undoFn=u||null;$('undo').hidden=!u;t.hidden=false;if(t.showPopover){if(t.matches(':popover-open'))t.hidePopover();t.showPopover()}clearTimeout(tt);tt=setTimeout(()=>t.hidden=true,u?8000:5000)}
function can(){if(ro)return false;if(ready)return true;toast('Tus libros aún no están disponibles. Espera un momento.');return false}

function setForm(v){const f=$('f-book').elements;for(const k in v)if(f[k] instanceof RadioNodeList)for(const r of f[k])r.checked=r.value===String(v[k]);else if(f[k])f[k].value=v[k]??'';sync()}
const getForm=()=>Object.fromEntries(new FormData($('f-book')));
function sync(){const g=getForm(),sg=g.type==='saga';$('sagabox').hidden=!sg;$('l-none').hidden=!sg;if(!sg&&g.status==='none')$('b-want').checked=true;const h=g.status==='have';$('mybox').hidden=!h;$('l-prio').hidden=$('l-rel').hidden=h;$('l-rate').hidden=$('l-review').hidden=$('l-readon').hidden=g.read!=='read'}
function drawPic(){$('p-box').innerHTML=pic.src?`<img class="cov" referrerpolicy="no-referrer" src="${esc(imgSrc(pic.src))}" alt="Portada">`:'';$('p-txt').textContent=pic.src?'Cambiar portada':'Añadir portada';$('p-del').hidden=!pic.src}
function setPic(src,blob=null){if(pic.blob)URL.revokeObjectURL(pic.src);pic={src:src||'',blob};$('p-file').value='';drawPic()}
$('p-del').onclick=()=>setPic('');
$('p-file').onchange=async e=>{const f=e.target.files[0];if(!f)return;$('b-err').hidden=true;try{const m=await createImageBitmap(f),k=Math.min(1,700/Math.max(m.width,m.height)),c=document.createElement('canvas');c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(m,0,0,c.width,c.height);const bl=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));if(!bl)throw 0;setPic(URL.createObjectURL(bl),bl)}catch{err('b-err','No se ha podido abrir esa imagen. Prueba con una foto JPG o PNG.')}};
// «hitSaga»: la saga de la ficha la ha puesto un resultado de la búsqueda. «twice»: duplicado del que ya se ha avisado.
let hitSaga=false,twice='';
function twin(g){const was=books.find(b=>b.id===editing),d={title:g.title,author:g.author,isbn:g.isbn};if(was&&norm(was.title)===norm(g.title)&&(was.isbn||'')===g.isbn.trim())return null;return books.filter(b=>b.id!==editing&&sameBook(b,d)).sort((a,b)=>(b.status==='have')-(a.status==='have')||(b.status==='want')-(a.status==='want'))[0]||null}
function openBook(b,pre={}){hitSaga=false;twice='';setPic(b?.cover);editing=b?b.id:null;const s=b?sagaOf(b):null;$('f-book').reset();$('b-err').hidden=true;
  setForm({status:tab==='want'?'want':'have',type:'solo',edition:'normal',prio:'2',read:'',rating:'',...(b?{status:b.status,type:s?'saga':'solo',sname:s?.name||'',vol:num(b.vol),total:s?.total||'',title:b.title||'',author:b.author||'',edition:b.edition||'normal',notes:b.notes||'',publisher:b.publisher||'',isbn:b.isbn||'',description:b.description||'',prio:String(b.prio||2),release:b.release||'',read:b.read||'',readOn:b.readOn?.length===10?b.readOn:'',rating:String(b.rating||''),review:b.review||'',loan:b.loan?.who||'',since:b.loan?.since||''}:{}),...pre});
  $('b-readhint').textContent=b?.readOn?.length===4?`Apuntado en ${b.readOn}, sin día.`:'Déjalo vacío si no te acuerdas.';
  hits=[];$('hits').innerHTML='';$('b-find').value='';$('b-msg').hidden=true;$('more').open=false;$('b-h').textContent=b?'Editar libro':'Añadir libro';$('b-del').hidden=!b;$('b-more').hidden=!!b;if(!$('d-book').open)$('d-book').showModal()}
const err=(i,m)=>{$(i).textContent=m;$(i).hidden=false};
const total=v=>{v=String(v||'').trim();if(!v)return null;const n=+v;return Number.isInteger(n)&&n>0&&n<=300?n:NaN};
let busy=false,moved=false;
$('f-book').addEventListener('submit',async e=>{e.preventDefault();if(busy||!can())return;const more=e.submitter?.value==='more',g=getForm(),sg=g.type==='saga';
  $('b-err').hidden=true;let s=null,vol=null,fresh=false;
  const checkTwin=()=>{const t=twin(g),k=t&&t.id+norm(g.title)+g.isbn;if(!t||twice===k)return false;twice=k;const sg=sagaOf(t),at=sg?` (${sg.name}, tomo ${num(t.vol)})`:'';
    err('b-err',`«${nameOf(t)}»${at} ${t.status==='have'?'ya está en tu estantería':t.status==='want'?'ya está en tu lista de deseos':'ya está en Sagas, como que te falta. Puedes marcarlo allí'}. Si quieres apuntarlo otra vez, por ejemplo en otra edición, vuelve a pulsar Guardar.`);return true};
  if(sg){if(!g.sname.trim())return err('b-err','Escribe el nombre de la saga.');vol=parseFloat(g.vol.replace(',','.'));if(!(vol>=0&&vol<=999))return err('b-err','Indica el número de tomo.');
    const tot=total(g.total);if(Number.isNaN(tot))return err('b-err','El total de tomos debe ser un número entre 1 y 300.');
    s=sagas.find(x=>fold(x.name)===fold(g.sname));
    const dup=s&&books.find(b=>b.id!==editing&&b.sagaId===s.id&&b.vol===vol);
    if(dup&&dup.status!=='none')return err('b-err',`El tomo ${num(vol)} de esta saga ya está apuntado. Edítalo desde Sagas.`);
    if(!(dup&&sameBook(dup,g))&&checkTwin())return;
    busy=true;
    if(dup&&!editing)editing=dup.id;else if(dup)await del('books',dup.id);
    const S=s?{...strip(s),author:s.author||g.author.trim(),total:tot??s.total??null}:{name:g.sname.trim(),author:g.author.trim(),total:tot,created:Date.now()};
    const sid=s?s.id:nid('sagas');fresh=!s;
    if(!s||JSON.stringify(S)!==JSON.stringify(strip(s)))if(!await put('sagas',sid,S)){busy=false;return}
    s={id:sid,...S}}
  else if(!g.title.trim())return err('b-err','Escribe el título del libro.');
  else if(checkTwin())return;
  busy=true;const old=books.find(b=>b.id===editing),id=editing||nid('books');
  let cov=pic.src;if(pic.blob){try{cov=(await api('/covers','POST',pic.blob)).url;setPic(cov)}catch(x){busy=false;return err('b-err','No se ha podido subir la portada: '+x.message)}}
  const ok=await put('books',id,{title:g.title.trim(),author:g.author.trim()||s?.author||'',status:g.status,edition:g.edition,sagaId:s?s.id:null,vol,notes:g.notes.trim(),publisher:g.publisher.trim(),isbn:g.isbn.trim(),description:g.description.trim(),prio:+g.prio,release:g.status==='have'?null:g.release||null,read:g.read,readOn:g.read!=='read'?null:g.readOn||(old?.readOn?.length===4?old.readOn:null),rating:+g.rating||null,review:g.review.trim(),loan:g.loan.trim()?{who:g.loan.trim(),since:g.since||day()}:null,cover:cov||null,created:old?.created||Date.now()});
  busy=false;if(!ok){err('b-err','No se ha podido guardar. Inténtalo de nuevo.');return}
  if(more){openBook(null,{status:g.status,type:g.type,edition:g.edition,author:g.author,...(sg?{sname:g.sname,total:g.total,vol:num(Math.floor(vol)+1)}:{})});$('b-title').focus();toast('Guardado.')}
  else{$('d-book').close();toast('Guardado.');if(fresh)complete(sagas.find(x=>x.id===s.id),true)}});
$('f-book').addEventListener('change',e=>{const was=books.find(b=>b.id===editing);if(e.target.id==='b-r2'&&was&&was.read!=='read'&&!$('b-readon').value)$('b-readon').value=day();sync();if(e.target.id==='b-sname'){hitSaga=false;const s=sagas.find(x=>fold(x.name)===fold(e.target.value));if(s){$('b-total').value=s.total||'';if(!$('b-author').value)$('b-author').value=s.author||''}}});
$('b-del').onclick=async()=>{const b=books.find(x=>x.id===editing);if(!b||!can())return;if(await del('books',b.id)){$('d-book').close();toast('Libro eliminado.',()=>put('books',b.id,strip(b)))}};

function openSaga(s){editSaga=s?s.id:null;armed=false;$('f-sag').reset();$('s-err').hidden=$('s-warn').hidden=true;$('s-h').textContent=s?'Editar saga':'Nueva saga';$('s-del').hidden=!s;$('s-del').textContent='Eliminar saga';$('s-l-own').hidden=!!s;
  if(s){$('s-name').value=s.name;$('s-author').value=s.author||'';$('s-total').value=s.total||''}if(!$('d-saga').open)$('d-saga').showModal()}
function parseOwn(t){const o=new Set();for(const p of t.split(/[,;\s]+(?![-–])/).filter(Boolean)){const m=p.match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);if(!m)return null;const a=+m[1],b=+(m[2]||a);if(b<a||b>300)return null;for(let i=a;i<=b;i++)o.add(i)}return [...o]}
$('f-sag').addEventListener('submit',async e=>{e.preventDefault();if(busy||!can())return;const n=$('s-name').value.trim(),a=$('s-author').value.trim(),t=total($('s-total').value),own=editSaga?[]:parseOwn($('s-own').value.replace(/\s*([-–])\s*/g,'$1'));
  $('s-err').hidden=true;
  if(!n)return err('s-err','Escribe el nombre de la saga.');if(Number.isNaN(t))return err('s-err','El total de tomos debe ser un número entre 1 y 300.');if(!own)return err('s-err','Escribe los tomos así: 1-4, 6');
  if(t&&own.some(i=>i>t))return err('s-err',`La saga tiene ${t} tomos y has marcado uno mayor.`);
  if(sagas.some(s=>s.id!==editSaga&&fold(s.name)===fold(n)))return err('s-err','Ya tienes una saga con ese nombre.');
  busy=true;const old=sagas.find(s=>s.id===editSaga),id=editSaga||nid('sagas');
  let ok=await put('sagas',id,{name:n,author:a,total:t,created:old?.created||Date.now()});
  if(ok)for(let i=0;i<own.length&&ok;i+=8)ok=(await Promise.all(own.slice(i,i+8).map(v=>put('books',nid('books'),{title:'',author:a,status:'have',edition:'normal',sagaId:id,vol:v,notes:'',created:Date.now()})))).every(Boolean);
  busy=false;if(!ok){if(!old)editSaga=id;return err('s-err','No se ha guardado todo. Revisa los tomos en Sagas.')}
  $('d-saga').close();if(!old)open.add(id);tab='sagas';render();toast('Guardado.')});
$('s-del').onclick=async()=>{const s=sagas.find(x=>x.id===editSaga);if(!s||busy||!can())return;
  if(!armed){armed=true;$('s-warn').hidden=false;$('s-del').textContent='Sí, eliminar';return}
  busy=true;const mine=books.filter(b=>b.sagaId===s.id);let ok=true;
  for(const b of mine)ok=ok&&(b.status==='none'?await del('books',b.id):await put('books',b.id,{...strip(b),title:b.title||`${s.name} ${num(b.vol)}`,sagaId:null,vol:null}));
  if(ok)ok=await del('sagas',s.id);busy=false;
  if(ok){$('d-saga').close();toast('Saga eliminada.',async()=>{await put('sagas',s.id,strip(s));for(const b of mine)await put('books',b.id,strip(b))})}};

// Completar saga: busca los tomos y deja marcarlos de golpe. En automático calla si no encuentra nada.
let vols=null,volN=0;
const lookup=async s=>{const mine=books.filter(b=>b.sagaId===s.id&&(b.isbn||b.title)).sort((a,b)=>!!b.isbn-!!a.isbn)[0];
  return api('/series?'+new URLSearchParams({saga:s.name,author:mine?.author||s.author||'',...(mine?{isbn:mine.isbn||'',title:mine.title||'',vol:mine.vol}:{})}))};
async function complete(s,auto,from){if(!s)return;const n=++volN,show=()=>{if(!$('d-vols').open)$('d-vols').showModal()};
  vols=null;$('v-err').hidden=true;$('v-all').hidden=$('v-ok').hidden=$('v-l-name').hidden=true;$('v-list').innerHTML='';$('v-h').textContent=s.name;$('v-p').textContent='Buscando los tomos…';if(!auto)show();
  let r;try{r=await(from?api('/series?key='+from.key):lookup(s))}catch(e){if(!auto&&n===volN)$('v-p').textContent=e.status===500?'La búsqueda no responde ahora. Inténtalo más tarde.':e.message;return}
  if(n!==volN||(!auto&&!$('d-vols').open)||(auto&&document.querySelector('dialog[open]')))return;
  if(from){// Si se ha escrito el nombre en español, se usa ese en vez del original.
    const w=sagaTyped(from.q,[s.author,...r.volumes.map(v=>v.author)].join(' ')),q=fold(w);if(/^OL/.test(from.key)&&q&&!fold(s.name).includes(q)&&!r.volumes.some(v=>fold(v.title).includes(q)))s={...s,name:w[0].toUpperCase()+w.slice(1)};
    s=sagas.find(x=>[s.name,r.name,r.alt].some(n=>n&&fold(x.name)===fold(n)))||s;$('v-h').textContent=s.name}
  const at=v=>s.id?books.find(b=>b.sagaId===s.id&&b.vol===v):null,rest=r.volumes.filter(v=>st(at(v.vol))==='none');
  if(!r.volumes.length||(auto&&!rest.length)){if(!auto)$('v-p').textContent=from?'No hemos encontrado los tomos de esta saga.':'No hemos encontrado los tomos de esta saga. Pulsa Editar en la saga e indica cuántos tiene: así también verás los que faltan.';return}
  drawVols(s,r.volumes);show()}
// El tomo ya apuntado en la saga o, si ahí falta, el mismo libro guardado suelto.
function volBooks(s,list){const used=new Set();return list.map(v=>{const slot=s.id?books.find(b=>b.sagaId===s.id&&b.vol===v.vol)||null:null;if(slot&&slot.status!=='none')return{slot,b:slot};
  const solo=books.filter(b=>!sagaOf(b)&&b.status!=='none'&&!used.has(b.id)&&sameBook({title:b.title,author:b.author},v)).sort((a,b)=>(b.status==='have')-(a.status==='have'))[0];if(solo)used.add(solo.id);return{slot,solo,b:solo||slot}})}
function drawVols(s,list){const at=volBooks(s,list),r={volumes:list};
  vols={s,list};$('v-h').textContent=s.name;$('v-l-name').hidden=!!s.id;$('v-name').value=s.name;$('v-p').textContent=`Hemos encontrado ${r.volumes.length} tomos. Toca los que tienes y pulsa Guardar; los demás saldrán como que faltan. Revisa los títulos, porque alguno puede venir mal.`;
  $('v-list').innerHTML=r.volumes.map((v,i)=>{const{b,solo}=at[i],c=st(b),t=b?.title||v.title;return `<div class="pick">${cover({title:t,cover:b?.cover||v.cover})}<div><b>${esc(num(v.vol))}. ${esc(t)}</b>${b?.title||v.translated?'':' <small>(título original)</small>'}${solo?' <small>(ya lo tenías apuntado suelto; pasará a la saga)</small>':''}</div><div class="opts" role="radiogroup" aria-label="Tomo ${esc(num(v.vol))}">${[['have','Tengo'],['want','Quiero'],['none','Falta']].map(([k,l])=>`<label><input type="radio" name="v${i}" value="${k}" ${c===k?'checked':''}><span>${l}</span></label>`).join('')}</div></div>`}).join('');
  $('v-all').hidden=$('v-ok').hidden=false}
$('v-all').onclick=e=>{const k=e.target.dataset.all;if(k)for(const i of $('v-list').querySelectorAll('.opts')){const now=i.querySelector(':checked')?.value;if(k==='have'||now==='none')i.querySelector(`[value=${k}]`).checked=true}};
// Tocar la portada o el título marca o desmarca «Tengo».
$('v-list').onclick=e=>{const p=e.target.closest('.pick');if(!p||e.target.closest('.opts'))return;const h=p.querySelector('[value=have]');(h.checked?p.querySelector('[value=none]'):h).checked=true};
$('f-vols').addEventListener('submit',async e=>{e.preventDefault();if(busy||!vols||!can())return;$('v-err').hidden=true;
  if(!vols.s.id){const name=$('v-name').value.trim();if(!name)return err('v-err','Escribe el nombre de la saga.');
    const same=sagas.find(x=>fold(x.name)===fold(name));if(same){drawVols(same,vols.list);return err('v-err','Ya tenías esta saga. Revisa las marcas y pulsa Guardar.')}
    const id=nid(),max=Math.max(...vols.list.map(v=>Math.floor(v.vol)));busy=true;const ok=await put('sagas',id,{name,author:vols.s.author||'',total:max>0&&max<=300?max:null,created:Date.now()});busy=false;
    if(!ok)return err('v-err','No se ha podido guardar. Inténtalo de nuevo.');vols.s={...vols.s,id,name}}
  busy=true;$('v-ok').disabled=true;$('v-err').hidden=true;
  const{s,list}=vols,g=Object.fromEntries(new FormData($('f-vols'))),jobs=[],spare=[],at=volBooks(s,list);
  list.forEach((v,i)=>{const{b,solo,slot}=at[i],status=g['v'+i];if(solo&&slot)spare.push(slot.id);
    if(b){const d={...strip(b),status,sagaId:s.id,vol:v.vol,title:b.title||v.title,author:b.author||v.author,cover:b.cover||v.cover||null};if(JSON.stringify(d)!==JSON.stringify(strip(b)))jobs.push([b.id,d])}
    else jobs.push([nid(),{title:v.title,author:v.author||s.author||'',status,edition:'normal',sagaId:s.id,vol:v.vol,notes:'',cover:v.cover||null,created:Date.now()}])});
  const max=Math.max(...list.map(v=>Math.floor(v.vol)));let ok=true;const now=sagas.find(x=>x.id===s.id);
  if(now&&(now.total||0)<max&&max<=300)ok=await put('sagas',s.id,{...strip(now),total:max});
  for(const id of spare)ok=ok&&await del('books',id);
  for(let i=0;i<jobs.length&&ok;i+=6)ok=(await Promise.all(jobs.slice(i,i+6).map(([id,d])=>put('books',id,d)))).every(Boolean);
  busy=false;$('v-ok').disabled=false;if(!ok)return err('v-err','No se ha guardado todo. Pulsa Guardar otra vez.');
  $('d-vols').close();tab='sagas';open.add(s.id);render();toast('Guardado.')});
$('d-vols').addEventListener('close',()=>{volN++;vols=null});

// Las marcas se ven al momento y se guardan por detrás, así se pueden tocar varias seguidas.
const saving=new Map();
async function push(id,before){if(saving.has(id))return saving.get(id);
  const job=(async()=>{writes++;try{for(let made=!!before;;made=true){const now=books.find(b=>b.id===id);if(!now)return true;const{book}=await api('/books/'+id,made?'PATCH':'PUT',made?{status:now.status}:strip(now)),cur=books.find(b=>b.id===id);if(!cur)return true;
      if(cur.status===now.status){books=books.map(b=>b.id===id?{...book,id}:b);return true}}}
    catch{books=[...books.filter(b=>b.id!==id),...(before?[before]:[])];return false}finally{writes--;saving.delete(id)}})();
  saving.set(id,job);return job}
async function mark(sid,list){if(!can())return;const s=sagas.find(x=>x.id===sid),jobs=[];if(!s)return;
  for(const[vol,status]of list){const b=books.find(x=>x.sagaId===sid&&x.vol===vol);if(st(b)===status)continue;
    const n=b?{...b,status}:{id:nid(),title:'',author:s.author||'',status,edition:'normal',sagaId:sid,vol,notes:'',created:Date.now()};
    books=[...books.filter(x=>x.id!==n.id),n];jobs.push([n.id,b])}
  const set=picked.get(sid);if(set)for(const[v]of list)set.delete(v);
  render();let bad=0;for(let i=0;i<jobs.length;i+=6)bad+=(await Promise.all(jobs.slice(i,i+6).map(([id,b])=>push(id,b)))).filter(x=>!x).length;
  if(bad){render();toast(bad===1?'Un tomo no se ha podido guardar. Inténtalo de nuevo.':`${bad} tomos no se han podido guardar. Inténtalo de nuevo.`)}}
// Cambia varios tomos a la vez y deja deshacerlo.
function markAll(sid,next,msg){const s=sagas.find(x=>x.id===sid),was=slots(s).filter(([v])=>next.some(n=>n[0]===v)).map(([v,b])=>[v,st(b)]);mark(sid,next);toast(msg,()=>mark(sid,was))}
function pickTap(d,sid){const s=sagas.find(x=>x.id===sid);if(!s||!can())return;const set=picked.get(sid)||new Set(),all=slots(s);picked.set(sid,set);
  if(d.pick!=null){const v=+d.pick;set.has(v)?set.delete(v):set.add(v)}
  else if(d.pall!=null){set.clear();for(const[v,b]of all)if(st(b)!=='have')set.add(v)}
  else if(d.bulk!=null){const next=all.filter(([,b])=>st(b)==='none').map(([v])=>[v,'want']);return next.length?markAll(sid,next,'Los que faltaban están ahora en «Quiero».'):toast('No falta ningún tomo por marcar.')}
  else{const next=all.filter(([v])=>set.has(v)).map(([v,b])=>[v,st(b)==='have'?'none':'have']);return next.length&&markAll(sid,next,'Guardado.')}
  render()}
document.addEventListener('click',async e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if(d.synall){synLong=d.synall;t.previousElementSibling.classList.remove('cut');t.hidden=true;return}
  if(d.synagain){const b=books.find(x=>x.id===d.synagain);if(b)loadSyn(b);return}
  if(t.closest('#d-one'))$('d-one').close();
  if(d.one){const b=books.find(x=>x.id===d.one);if(b)openOne(b)}
  else if(d.view){view=d.view;store('view',view);render()}
  else if(t.id==='b-filter'){const was=!$('tools').hidden;filters=!was;if(was)for(const i of['q','f-ed','f-type','f-saga','f-read'])$(i).value='';render();if(filters)$('q').focus()}
  else if(d.tab){moved=true;scrollTo(0,0);tab=d.tab;shown=200;render()}
  else if(d.k){const[a,v,s]=d.k.split('|');mark(a,[[+v,s]])}
  else if(d.pick!=null||d.pall!=null||d.psave!=null||d.bulk!=null)pickTap(d,t.closest('.saga').dataset.id)
  else if(d.b){const b=books.find(x=>x.id===d.b);if(b&&ro)toast([nameOf(b),b.author].filter(Boolean).join(', '));else if(b&&can())openBook(b)}
  else if(d.slot){const[a,v]=d.slot.split('|'),s=sagas.find(x=>x.id===a);if(s&&can())openBook(null,{status:'have',type:'saga',sname:s.name,total:s.total||'',vol:num(v),author:s.author||''})}
  else if(d.es){const s=sagas.find(x=>x.id===d.es);if(s&&can())openSaga(s)}
  else if(d.done){const b=books.find(x=>x.id===d.done);if(b&&can()&&await put('books',b.id,{...strip(b),read:'read',readOn:day()}))toast('Marcado como leído hoy.',()=>put('books',b.id,strip(b)))}
  else if(d.offer)takeOffer(d.offer,d.as)
  else if(d.nooffer){const was=store('ocultos:'+lib)||'';store('ocultos:'+lib,[...hiddenOffers(),d.nooffer].join('|'));render();toast('Oculto en este dispositivo.',()=>{store('ocultos:'+lib,was);render()})}
  else if(d.year){year=+d.year;dated.clear();render()}
  else if('goal'in d){if(can())openGoal()}
  else if('picture'in d)picture()
  else if(d.undated){dated.has(d.undated)?dated.delete(d.undated):dated.add(d.undated);render()}
  else if('setyear'in d)dateAll()
  else if(d.given)deliver(d.given,d.to)
  else if(d.give)openGift(d.give,d.t)
  else if(d.edit)openGift(d.edit,d.t,claimOf(d.edit))
  else if(d.date!=null)openDate(dates.find(f=>f.id===d.date))
  else if('newsoon'in d){if(can()){openBook(null,{status:'want'});$('b-rel').scrollIntoView({block:'center'})}}
  else if(t.id==='lucky'||'again'in d)lucky()
  else if(d.start){const b=books.find(x=>x.id===d.start);if(b&&can()&&await put('books',b.id,{...strip(b),read:'reading'})){$('d-luck').close();toast('¡A leer! Está marcado como «Leyendo».',()=>put('books',b.id,strip(b)))}}
  else if(d.luckgive){$('d-luck').close();openGift(d.luckgive,d.t)}
  else if(d.free){const c=claimOf(d.free);if(c)try{await api('/claims/'+encodeURIComponent(d.free),'DELETE');claims=claims.filter(x=>x.item!==c.item);render();toast('Reserva quitada.',async()=>{try{await api('/claims/'+encodeURIComponent(c.item),'PUT',c);await load()}catch(e){toast(e.message)}})}catch(e){toast(e.message)}}
  else if(d.saga){const s=found[+d.saga],q=$('b-find').value.trim();if(s&&can()){$('d-book').close();complete({id:null,name:s.name,author:s.author,total:null},false,{key:s.key,q})}}
  else if(d.hit)useHit(hits[+d.hit])
  else if(d.got){const b=books.find(x=>x.id===d.got);if(b&&can()&&await put('books',b.id,{...strip(b),status:'have'}))toast('Ya está en tu estantería.',()=>put('books',b.id,strip(b)))}
  else if(d.back){const b=books.find(x=>x.id===d.back);if(b&&can()&&await put('books',b.id,{...strip(b),loan:null}))toast('Devuelto.',()=>put('books',b.id,strip(b)))}
  else if(d.comp){const s=sagas.find(x=>x.id===d.comp);if(s&&can())complete(s)}
  else if('new'in d||t.id==='add'){if(can())openBook(null)}
  else if('news'in d||t.id==='newsaga'){if(can())openSaga(null)}
  else if('more'in d){shown+=200;render()}
  else if('clear'in d){for(const i of['q','f-ed','f-type','f-saga','f-read'])$(i).value='';render()}
  else if('close'in d)t.closest('dialog').close()
  else if(t.id==='undo'&&undoFn){const u=undoFn;undoFn=null;$('toast').hidden=true;u()}});
document.addEventListener('toggle',e=>{const i=e.target.dataset?.d;if(i)e.target.open?open.add(i):open.delete(i);if(i?.startsWith('syn-')&&e.target.open){const b=books.find(x=>'syn-'+x.id===i);if(b)loadSyn(b)}},true);
for(const i of['q','f-ed','f-type','f-saga','f-read','sort','sort-w'])$(i).addEventListener('input',()=>{shown=200;render()});
const store=(k,v)=>{try{return v===undefined?localStorage.getItem(k):localStorage.setItem(k,v)}catch{return null}};
$('f-gift').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const who=$('g-who').value.trim();if(!who)return err('g-err','Escribe tu nombre.');busy=true;let stale=false;
  const old=giving.old,c={who,title:giving.t,state:new FormData($('f-gift')).get('state')||'',note:$('g-note').value.trim()};
  try{await api('/claims/'+encodeURIComponent(giving.k),old?'PATCH':'PUT',c);if(!old)store('who',who);claims=[...claims.filter(x=>x.item!==giving.k),{...c,title:old?.title||c.title,item:giving.k,created:old?.created||Date.now()}];$('d-gift').close();render();toast(old?'Guardado.':'Reservado. ¡Gracias!')}
  catch(x){err('g-err',x.message);stale=x.status===409||x.status===404}finally{busy=false}if(stale)load()});
function openGift(k,t,old){giving={k,t,old};$('f-gift').reset();$('g-h').textContent=old?'Cambiar reserva':'Reservar regalo';$('g-ok').textContent=old?'Guardar':'Lo regalo yo';$('g-what').textContent=t;$('g-err').hidden=true;$('g-who').value=old?old.who:store('who')||'';$('g-note').value=old?.note||'';for(const r of $('f-gift').elements.state)r.checked=r.value===(old?.state||'');$('d-gift').showModal()}

// Entregado o por entregar, en cualquier momento.
async function deliver(k,state){const c=claimOf(k);if(!c||busy)return;busy=true;const set=async s=>{await api('/claims/'+encodeURIComponent(k),'PATCH',{...c,state:s});claims=claims.map(x=>x.item===k?{...x,state:s}:x);render()};
  try{await set(state);toast(state?'Entregado. Lo tienes al final de la lista.':'Vuelve a estar por entregar.',()=>set(c.state).catch(e=>toast(e.message)))}catch(e){toast(e.message)}finally{busy=false}}
let dating=null;
function openDate(f){dating=f||null;$('t-h').textContent=f?'Cambiar fecha':'Añadir fecha';$('t-name').value=f?.name||'';$('t-day').value=f?.day||'';$('t-year').checked=f?f.yearly:true;$('t-del').hidden=!f;$('t-err').hidden=true;$('d-date').showModal()}
async function saveDate(f){await api('/dates/'+f.id,'PUT',f);dates=[...dates.filter(x=>x.id!==f.id),f];render()}
$('f-date').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const name=$('t-name').value.trim(),d=$('t-day').value;
  if(!name)return err('t-err','Escribe qué se celebra.');if(!d)return err('t-err','Elige la fecha.');busy=true;
  try{await saveDate({id:dating?.id||nid(),name,day:d,yearly:$('t-year').checked});$('d-date').close();toast('Fecha guardada.')}catch(x){err('t-err',x.message)}finally{busy=false}});
$('t-del').onclick=async()=>{const f=dating;if(!f||busy)return;busy=true;try{await api('/dates/'+f.id,'DELETE');dates=dates.filter(x=>x.id!==f.id);render();$('d-date').close();toast('Fecha eliminada.',()=>saveDate(f).catch(x=>toast(x.message)))}catch(x){err('t-err',x.message)}finally{busy=false}};

// Sorpréndeme: una lectura pendiente o, en la vista de regalos, un deseo libre ya publicado.
let lastLuck='';
function lucky(){let r,p=[];
  if(ro)r=freeBy(day());
  else{p=books.filter(b=>b.status==='have'&&!b.read&&!b.loan);r=p.filter(b=>!sagaOf(b)||!books.some(x=>x.status==='have'&&x.read!=='read'&&x.sagaId===b.sagaId&&x.vol<b.vol))}// De una saga, el primer tomo sin leer, y solo si no se está leyendo otro anterior.
  const many=r.length>1;if(many)r=r.filter(b=>b.id!==lastLuck);
  if(ro)r=r.flatMap(b=>Array(b.prio||2).fill(b));// Los más deseados salen más.
  const b=r[Math.floor(Math.random()*r.length)];lastLuck=b?.id||'';
  $('l-h').textContent=b?(ro?'¿Y si le regalas este?':'Tu próxima lectura'):ro?'No queda ningún deseo libre':p.length?'Termina antes lo que tienes empezado':'No tienes lecturas pendientes';
  $('l-body').innerHTML=b?`<div class="row">${cover(b)}<div class="info"><strong>${esc(nameOf(b))}</strong><small>${esc(meta(b))}</small>${ro&&PRIO[b.prio]?`<small class="${b.prio===3?'love':''}">${PRIO[b.prio][1]}</small>`:''}${b.notes?`<small>${esc(b.notes)}</small>`:''}</div></div>${synBox(b)}`:`<p>${ro?'Todos los deseos publicados tienen ya quien los regale.':p.length?'Lo que te queda por leer va después de un tomo que estás leyendo o que has prestado.':'Los libros que tengas y no estén leídos aparecerán aquí.'}</p>`;
  $('l-acts').innerHTML=(b?(ro?`<button class="main" data-luckgive="${esc(itemKey(b))}" data-t="${esc(nameOf(b))}">Lo regalo yo</button>`:`<button class="main" data-start="${esc(b.id)}">Empezar a leer</button>`)+(many?'<button data-again>Otro</button>':''):'')+'<button data-close>Cerrar</button>';
  if(!$('d-luck').open)$('d-luck').showModal();if(b)loadSyn(b)}

let asked=0,found=[];
async function find(){const q=$('b-find').value.trim(),n=++asked,m=t=>{$('b-msg').textContent=t;$('b-msg').hidden=!t};
  if(q.length<3)return m('Escribe al menos tres letras.');$('hits').innerHTML='';m('Buscando…');
  try{const j=await api('/search?q='+encodeURIComponent(q));if(n!==asked)return;hits=j.results;found=j.sagas||[];m(hits.length||found.length?'':'No hemos encontrado nada. Prueba con el ISBN o rellena la ficha a mano.');
    $('hits').innerHTML=(found.length?`<h3>Sagas</h3>${found.map((s,i)=>`<button type="button" class="hit" data-saga="${i}"><span class="cov" style="--c:${col(s.name)[0]};--t:${col(s.name)[1]}"></span><span><b>${esc(s.name)}</b><small>${esc([s.author,'Ver todos los tomos'].filter(Boolean).join(' · '))}</small></span></button>`).join('')}${hits.length?'<h3>Libros</h3>':''}`:'')+hits.map((b,i)=>`<button type="button" class="hit" data-hit="${i}">${okCover(b.cover)?`<img class="cov" loading="lazy" referrerpolicy="no-referrer" src="${esc(imgSrc(b.cover))}" alt="">`:'<span class="cov" style="--c:#12525e;--t:#fff"></span>'}<span><b>${esc(b.title)}</b><small>${esc([b.author,b.publisher,b.year].filter(Boolean).join(' · '))}</small></span></button>`).join('')}
  catch(e){if(n===asked)m(e.status===500?'La búsqueda no responde ahora. Puedes rellenar la ficha a mano.':e.message)}}
$('b-go').onclick=find;$('b-find').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();find()}});
// Al editar, lo que el resultado no traiga se queda como estaba; y la foto propia no se cambia sola.
function useHit(b){if(!b)return;const g=getForm(),was=books.find(x=>x.id===editing),s=b.saga&&sagas.find(x=>[b.saga,b.sagaAlt].some(n=>n&&fold(x.name)===fold(n)));
  setForm({title:b.title,author:b.author||was?.author||(hitSaga?'':g.author),publisher:b.publisher||was?.publisher||'',isbn:b.isbn||was?.isbn||'',description:b.description||was?.description||'',...(b.saga?{type:'saga',sname:s?s.name:b.saga,vol:num(b.vol),total:s?.total||(hitSaga?'':g.total)||''}:hitSaga?{type:sagaOf(was||{})?'saga':'solo',sname:sagaOf(was||{})?.name||'',vol:num(was?.vol),total:sagaOf(was||{})?.total||''}:{})});
  hitSaga=!!b.saga;if(!pic.blob&&!/^\/api\/covers\//.test(pic.src))setPic(okCover(b.cover)||okCover(was?.cover));$('hits').innerHTML='';$('b-msg').textContent='Ficha rellenada. Revisa los datos y elige la edición.';$('b-msg').hidden=false;$('b-title').scrollIntoView({block:'center'})}

// Escáner: el lector se descarga solo la primera vez que se usa.
let zx=null,scanN=0;
const reader=()=>zx??=import('./vendor/zxing/reader/index.js').then(async m=>{await m.prepareZXingModule({overrides:{locateFile:f=>new URL('vendor/zxing/'+f,location.origin+'/').href},fireImmediately:true});return m}).catch(e=>{zx=null;throw e});
const isIsbn=t=>/^97[89]\d{10}$/.test(t);
$('b-scan').onclick=async()=>{const n=++scanN,m=t=>{$('c-msg').textContent=t},v=$('c-v');let cam=null;m('Abriendo la cámara…');$('d-scan').showModal();
  const live=()=>n===scanN&&$('d-scan').open;
  try{if(!navigator.mediaDevices?.getUserMedia)throw{name:'none'};
    const lib=reader();lib.catch(()=>{});
    cam=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
    if(!live())return;v.srcObject=cam;await v.play();const z=await lib;m('Apunta al código de barras de la contraportada.');
    const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});let code='';
    while(live()&&!code){if(v.videoWidth){c.width=v.videoWidth;c.height=v.videoHeight;x.drawImage(v,0,0);
        const r=await z.readBarcodes(x.getImageData(0,0,c.width,c.height),{formats:['EAN13'],tryHarder:true,maxNumberOfSymbols:4});
        const t=r.map(b=>b.text);code=t.find(isIsbn)||'';if(!code&&t.length)m('Ese código no es de un libro. Busca el que empieza por 978 o 979.')}
      if(!code)await new Promise(r=>setTimeout(r,120))}
    if(!code||!live())return;$('d-scan').close();navigator.vibrate?.(60);$('b-find').value=code;
    const own=books.find(b=>b.id!==editing&&String(b.isbn||'').replace(/\D/g,'')===code&&b.status!=='none');
    await find();if(hits.length===1&&$('b-find').value===code)useHit(hits[0]);else if(!hits.length){$('b-isbn').value=code;$('more').open=true}
    if(own){$('b-msg').textContent=`Ojo: «${nameOf(own)}» ya está en ${own.status==='have'?'tu estantería':'tu lista de deseos'}.`;$('b-msg').hidden=false;$('finder').scrollIntoView()}
  }catch(e){if(live())m({NotAllowedError:'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador para esta web, o escribe el ISBN.',NotFoundError:'No se encuentra ninguna cámara. Escribe el ISBN.',none:'Este navegador no deja usar la cámara. Abre la app en Chrome o Safari, o escribe el ISBN.'}[e?.name]||'No se ha podido usar la cámara. Escribe el ISBN.')}
  finally{cam?.getTracks().forEach(t=>t.stop());if(n===scanN)v.srcObject=null}};
$('d-scan').addEventListener('close',()=>{scanN++;$('c-v').srcObject=null});

// Copia de seguridad: libros, sagas y las fotos subidas.
function give(name,type,data){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
const fileName=ext=>`${fold(document.title).replace(/[^a-z0-9]+/g,'-')||'biblioteca'}-${day()}.${ext}`;
const dataUrl=b=>new Promise((y,n)=>{const r=new FileReader();r.onload=()=>y(r.result);r.onerror=n;r.readAsDataURL(b)});
$('k-save').onclick=async e=>{if(!can())return;const t=e.currentTarget;t.disabled=true;try{const photos={};let lost=0;
    for(const b of books)if(/^\/api\/covers\//.test(b.cover||'')){try{const r=await fetch(b.cover);if(!r.ok)throw 0;photos[b.cover]=await dataUrl(await r.blob())}catch{lost++}}
    give(fileName('json'),'application/json',JSON.stringify({app:'app-libros',version:1,name:document.title,saved:new Date().toISOString(),books,sagas,goals,photos}));toast(lost?`Copia descargada, pero faltan ${lost} fotos. Inténtalo de nuevo con mejor conexión.`:'Copia descargada.')}finally{t.disabled=false}};
$('k-csv').onclick=()=>{if(!can())return;const S={have:'Tengo',want:'Quiero',none:'Falta'},q=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return `"${v.replace(/"/g,'""')}"`};
  const H=['Título','Autor','Saga','Tomo','Estado','Edición','Editorial','ISBN','Ilusión','Lectura','Leído','Nota','Comentario','Prestado a','Desde','Sale el','Notas'];
  const R=[...books].sort((a,b)=>by(a.title||'',b.title||'')).map(b=>[nameOf(b),b.author,sagaOf(b)?.name,b.vol,S[b.status],ED[b.edition],b.publisher,b.isbn,b.status==='want'?PRIO[b.prio]?.[0]||'Me gusta':'',b.status==='have'?READ[b.read]||'Pendiente':'',b.readOn,b.rating,b.review,b.loan?.who,b.loan?.since,b.status==='have'?'':b.release,b.notes]);
  give(fileName('csv'),'text/csv;charset=utf-8','\ufeff'+[H,...R].map(r=>r.map(q).join(';')).join('\r\n'));toast('Lista descargada.')};
let copy=null;
$('k-file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!can())return;
  try{copy=JSON.parse(await f.text());if(copy.app!=='app-libros'||!Array.isArray(copy.books)||!Array.isArray(copy.sagas))throw 0}catch{return toast('Ese archivo no es una copia de esta app.')}
  $('k-p').textContent=`La copia de «${copy.name||'biblioteca'}» es del ${nice(day(new Date(copy.saved)))} y tiene ${copy.books.length} libros. Los que coincidan volverán a estar como en la copia y los que falten se añadirán. Lo que hayas añadido después no se borra.`;$('k-err').hidden=true;$('d-rest').showModal()};
$('f-rest').addEventListener('submit',async e=>{e.preventDefault();if(busy||!can())return;busy=true;$('k-ok').disabled=$('k-no').disabled=true;$('k-ok').textContent='Restaurando…';
  const okId=x=>x&&/^[\w-]{1,64}$/.test(x.id);let done=false;
  try{const photo=async u=>{if(!/^\/api\/covers\//.test(u||''))return u||null;if((await fetch(u,{cache:'no-store'})).ok)return u;const d=/^data:image\/jpeg;base64,(.+)$/.exec(copy.photos?.[u]||'');return d?(await api('/covers','POST',new Blob([Uint8Array.from(atob(d[1]),c=>c.charCodeAt(0))]))).url:null};
    const all=async(list,fn)=>{for(let i=0;i<list.length;i+=6)await Promise.all(list.slice(i,i+6).map(fn))};
    await all(copy.sagas.filter(okId),s=>api('/sagas/'+s.id,'PUT',strip(s)));
    await all(copy.books.filter(okId),async b=>api('/books/'+b.id,'PUT',{...strip(b),cover:await photo(b.cover)}));
    for(const[y,n]of Object.entries(copy.goals||{}))if(/^20\d\d$/.test(y)&&n)await api('/goals/'+y,'PUT',{n});done=true}
  catch(x){err('k-err','No se ha podido restaurar todo: '+x.message+' Puedes volver a intentarlo.')}
  busy=false;$('k-ok').disabled=$('k-no').disabled=false;$('k-ok').textContent='Restaurar';await load();if(done){$('d-rest').close();toast('Copia restaurada.')}});

const note=m=>{$('note').textContent=m;$('note').hidden=!m};
// Si no hay conexión, lo intenta de nuevo sola cada pocos segundos y en cuanto vuelve.
let again;
const refresh=()=>{clearTimeout(again);if(document.hidden||!lib)return;if(writes||busy||document.querySelector('dialog[open]')){if(!$('note').hidden)again=setTimeout(refresh,8000)}else load()};
// Mientras la app está abierta, sus libros pasan al español sin esperar a la revisión de cada pocos minutos.
let reviewed='';
async function review(){const from=lib+key;if(reviewed===from)return;reviewed=from;let news=0,bad=0;
  for(let i=0;i<400&&from===lib+key&&!document.hidden;i++){let r;try{r=await api('/review','POST')}catch{r={seen:1,done:0,changed:0}}
    news+=r.changed;bad=r.done||!r.seen?0:bad+1;
    if(news&&(news>=4||!r.seen)&&!document.querySelector('dialog[open]')){news=0;await load()}
    if(!r.seen||bad>2)break}
  if(news&&from===lib+key)load();if(document.hidden||bad>2)reviewed=''}
async function load(){clearTimeout(again);if(writes||busy)return;const from=lib+key;try{const d=await api('');if(from!==lib+key||writes||busy)return;books=d.books;sagas=d.sagas;claims=d.claims||[];dates=d.dates||[];goals=d.goals||{};
    if(!ready){ro=d.role!=='owner';document.body.classList.toggle('ro',ro);if(ro&&!moved||ro&&tab==='year')tab='want';if(!ro&&tab==='gifts')tab='have';$('name').textContent=document.title=d.name}
    ready=true;note('');render();review()}
  catch(e){if(from!==lib+key)return;note(e.status===403?'Este enlace ya no es válido. Pide uno nuevo a quien te lo pasó.':e.status?e.message:'Sin conexión. En cuanto vuelva, la app lo intentará sola.');if(e.status!==403)again=setTimeout(refresh,8000)}}
function enter(){const pass=store('admin');$('mine').hidden=!pass;
  const m=/^#?([\w-]+)(?:\.(\w+))?$/.exec(location.hash||store('last')||'');
  if(!m&&pass)return location.replace('admin.html');
  if(!m||!(m[2]||pass))return note('Abre la app con el enlace que te han enviado.');
  const link=m[1]+(m[2]?'.'+m[2]:'');lib=m[1];key=m[2]||pass;store('last',link);if(!location.hash)history.replaceState(null,'','#'+link);
  // En el móvil de quien administra, un enlace abierto queda guardado en «Mis bibliotecas».
  if(pass&&m[2])fetch(`/api/admin/libraries/${lib}/links`,{method:'POST',headers:{authorization:'Bearer '+pass,'content-type':'application/json'},body:JSON.stringify({key})}).catch(()=>{});
  view=['mix','covers','list'].find(v=>v===store('view'))||'covers';ready=false;books=[];sagas=[];claims=[];dates=[];goals={};year=new Date().getFullYear();dated.clear();render();load()}
// Si una portada no carga, se ve la tapa de color en su lugar.
document.addEventListener('error',e=>{const i=e.target;if(i.tagName!=='IMG'||!i.classList.contains('cov'))return;const s=document.createElement('span');s.className='cov';s.style.cssText=i.style.cssText||'--c:#12525e;--t:#fff';s.textContent=i.alt.replace(/^Portada( de )?/,'');i.replaceWith(s)},true);
addEventListener('hashchange',enter);
document.addEventListener('visibilitychange',refresh);addEventListener('online',refresh);
enter();
