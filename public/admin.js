const $ = (i) => document.getElementById(i);
let pass = '';
const fail = (m) => { $('err').textContent = m; $('err').hidden = !m; };

async function api(path = '', data) {
  const r = await fetch('/api/admin/libraries' + path, {
    method: data ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + pass, 'content-type': 'application/json' }, body: data && JSON.stringify(data),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Algo ha fallado.');
  return j;
}
async function run(fn) { fail(''); try { await fn(); } catch (e) { fail(e.message); } }

function links(l) {
  $('l-name').textContent = l.name;
  for (const k of ['owner', 'gift']) $('l-' + k).value = `${location.origin}/#${l.id}.${l[k]}`;
  $('links').hidden = false;
  $('links').scrollIntoView();
}
async function list() {
  const { libraries } = await api();
  $('libs').replaceChildren(...libraries.map((l) => {
    const li = document.createElement('li'), name = document.createElement('strong'), b = document.createElement('button');
    li.className = 'row'; name.className = 'info'; name.textContent = l.name; b.textContent = 'Cambiar enlaces';
    let sure = false;
    b.onclick = () => {
      if (!sure) { sure = true; b.textContent = 'Los actuales dejarán de funcionar. ¿Seguir?'; return; }
      run(async () => { links(await api(`/${l.id}/keys`, {})); await list(); });
    };
    li.append(name, b);
    return li;
  }));
}
$('login').onsubmit = (e) => { e.preventDefault(); pass = $('pass').value; run(async () => { await list(); $('login').hidden = true; $('in').hidden = false; }); };
$('new').onsubmit = (e) => { e.preventDefault(); run(async () => { links(await api('', { name: $('lname').value })); $('lname').value = ''; await list(); }); };
for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
  const i = $(b.dataset.copy); i.select();
  try { await navigator.clipboard.writeText(i.value); b.textContent = 'Copiado'; } catch { fail('Mantén pulsado el enlace para copiarlo.'); }
};
