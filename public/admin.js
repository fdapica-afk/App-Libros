import { vestir } from './epoca.js';
const $ = (i) => document.getElementById(i);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
let pass = store('admin'), libs = [], shown = null, timer;

const LINKS = {
  owner: ['Enlace para gestionar los libros', 'Para la persona dueña de la biblioteca. Con él añade y cambia sus libros.'],
  gift: ['Enlace de regalos', 'Para familia y amistades. Muestra quién regala cada libro, así que no se lo pases a la persona dueña.'],
};

async function api(path, method = 'GET', data) {
  let r;
  try {
    r = await fetch(`/api/admin/${path}`, { method, headers: { authorization: `Bearer ${pass || ''}`, 'content-type': 'application/json' }, body: data && JSON.stringify(data) });
  } catch { throw new Error('Sin conexión. Comprueba tu internet e inténtalo de nuevo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Algo ha fallado. Inténtalo de nuevo.'), { status: r.status });
  return j;
}
const note = (m) => { $('note').textContent = m; $('note').hidden = !m; };
function toast(m) { $('toast').firstChild.textContent = m; $('toast').hidden = false; clearTimeout(timer); timer = setTimeout(() => { $('toast').hidden = true; }, 5000); }
const url = (l, who) => `${location.origin}/#${l.id}.${l.links[who]}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function render() {
  vestir();
  $('login').hidden = !!pass; $('add').hidden = $('bye').hidden = !pass;
  $('list').innerHTML = !pass ? '' : libs.map((l) => `<section class="saga"><div class="shead"><div><h2>${esc(l.name)}</h2><p>Tiene ${plural(l.have, 'libro', 'libros')} y quiere ${plural(l.want, 'libro', 'libros')}</p></div></div>
    <div class="foot" style="margin-top:14px"><a class="btn main" href="/#${esc(l.id)}">Ver biblioteca</a><button data-act="name" data-id="${esc(l.id)}">Cambiar nombre</button></div>
    <details data-id="${esc(l.id)}" ${shown === l.id ? 'open' : ''}><summary>Enlaces y ajustes</summary>${Object.entries(LINKS).map(([who, [title, help]]) => `<div class="link"><h3>${title}</h3><p>${help}</p>${l.links[who]
      ? `<div class="foot"><button data-act="copy" data-id="${esc(l.id)}" data-who="${who}">Copiar</button>${navigator.share ? `<button data-act="share" data-id="${esc(l.id)}" data-who="${who}">Compartir</button>` : ''}<button data-act="renew" data-id="${esc(l.id)}" data-who="${who}">Cambiar enlace</button></div>`
      : `<p><b>Sigue funcionando, pero se creó antes de que la app guardara los enlaces.</b> Pégalo aquí una vez para tenerlo siempre a mano.</p><div class="foot"><button data-act="paste" data-id="${esc(l.id)}" data-who="${who}">Pegar enlace</button><button data-act="renew" data-id="${esc(l.id)}" data-who="${who}">Crear uno nuevo</button></div>`}</div>`).join('')}
    <div class="link"><button class="danger" data-act="del" data-id="${esc(l.id)}">Eliminar biblioteca</button></div></details></section>`).join('')
    || '<div class="empty"><h2>Aún no hay bibliotecas</h2><p>Crea la primera y comparte sus enlaces.</p></div>';
}
async function load() {
  if (!pass) return render();
  try { libs = (await api('libraries')).libraries; note(''); } catch (e) {
    if (e.status === 403) { pass = null; store('admin', null); note('La contraseña ha cambiado. Vuelve a entrar.'); } else note(e.message);
  }
  render();
}

let act = null, busy = false;
function ask({ title, text = '', label = '', value = '', ok, danger, run }) {
  act = run; $('d-h').textContent = title; $('d-p').textContent = text; $('d-p').hidden = !text;
  $('d-l').hidden = !label; $('d-t').textContent = label; $('d-i').value = value; $('d-ok').textContent = ok; $('d-err').hidden = true;
  $('d').showModal(); if (danger) $('d-no').focus();
}
$('f').onsubmit = async (e) => {
  e.preventDefault(); if (busy) return; busy = true; $('d-err').hidden = true;
  try { const m = await act($('d-i').value.trim()); await load(); $('d').close(); toast(m); } catch (x) { $('d-err').textContent = x.message; $('d-err').hidden = false; } finally { busy = false; }
};
$('d-no').onclick = () => $('d').close();

$('add').onclick = () => ask({ title: 'Nueva biblioteca', label: 'Nombre', ok: 'Crear', run: async (name) => { shown = (await api('libraries', 'POST', { name })).id; return 'Biblioteca creada. Ya puedes compartir sus enlaces.'; } });
$('list').addEventListener('toggle', (e) => { const i = e.target.dataset.id; if (e.target.open) shown = i; else if (shown === i) shown = null; }, true);
$('list').onclick = async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const l = libs.find((x) => x.id === b.dataset.id), who = b.dataset.who, path = `libraries/${l.id}`;
  if (b.dataset.act === 'copy') { try { await navigator.clipboard.writeText(url(l, who)); toast('Enlace copiado.'); } catch { ask({ title: LINKS[who][0], label: 'Mantén pulsado para copiar', value: url(l, who), ok: 'Hecho', run: async () => 'Listo.' }); } }
  if (b.dataset.act === 'share') navigator.share({ title: l.name, url: url(l, who) }).catch(() => {});
  if (b.dataset.act === 'name') ask({ title: 'Cambiar nombre', label: 'Nombre', value: l.name, ok: 'Guardar', run: async (name) => { await api(path, 'PATCH', { name }); return 'Nombre cambiado.'; } });
  if (b.dataset.act === 'renew') ask({ title: 'Crear un enlace nuevo', text: `El actual (${LINKS[who][0].toLowerCase()}) dejará de funcionar y tendrás que enviar el nuevo a quien lo use. Los libros y las reservas no cambian.`, ok: 'Crear enlace nuevo', danger: true, run: async () => { await api(`${path}/keys`, 'POST', { role: who }); return 'Enlace nuevo creado.'; } });
  if (b.dataset.act === 'paste') ask({ title: 'Guardar enlace', label: LINKS[who][0], ok: 'Guardar', run: async (v) => {
    const m = /#([\w-]+)\.(\w+)\s*$/.exec(v);
    if (!m || m[1] !== l.id) throw new Error('Ese enlace no es de esta biblioteca.');
    const { role } = await api(`${path}/links`, 'POST', { key: m[2] });
    return role === who ? 'Enlace guardado.' : `Guardado como ${LINKS[role][0].toLowerCase()}, que es el que has pegado.`;
  } });
  if (b.dataset.act === 'del') ask({ title: 'Eliminar biblioteca', text: `Se borran para siempre todos los libros, sagas y reservas de «${l.name}». No se puede deshacer.`, label: 'Escribe su nombre para confirmar', ok: 'Eliminar para siempre', danger: true, run: async (name) => { await api(path, 'DELETE', { name }); if ((store('last') || '').split('.')[0] === l.id) store('last', null); return 'Biblioteca eliminada.'; } });
};
$('login').onsubmit = async (e) => {
  e.preventDefault(); $('p-err').hidden = true;
  try { pass = (await api('login', 'POST', { password: $('pass').value })).pass; store('admin', pass); $('pass').value = ''; note(''); await load(); } catch (x) { $('p-err').textContent = x.message; $('p-err').hidden = false; }
};
$('out').onclick = () => { pass = null; store('admin', null); libs = []; render(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && pass && !$('d').open) load(); });
load();
