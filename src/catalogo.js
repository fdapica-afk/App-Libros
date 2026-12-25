// Sagas con su nombre y sus tomos en español. Open Library suele tenerlas solo en inglés, o no tenerlas.
import wikidata from './catalogo.json' with { type: 'json' };
import extras from './extras.json' with { type: 'json' };
import fixes from './ajustes.json' with { type: 'json' };

export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// «The Bridgertons Series» y «Bridgerton» son la misma saga.
const core = (s) => norm(s).replace(/^(the|a|an|el|la|los|las|saga|serie|trilogia)( de| del)? /, '').replace(/ (series|saga|trilogy|trilogia|serie)$/, '').replace(/s$/, '');
const surname = (a) => norm(String(a || '').split(',')[0]).split(' ').pop();
export const sameAuthor = (a, b) => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (` ${x} `.includes(` ${surname(b)} `) || ` ${y} `.includes(` ${surname(a)} `));
};
export const sameName = (a, b) => !!core(a) && core(a) === core(b);

let list;
// Lo escrito a mano manda sobre lo de Wikidata. Se prepara una sola vez, en la primera búsqueda.
const all = () => {
  if (list) return list;
  const read = ([key, name, alt, author, vols]) => ({
    key, name, alt: alt || '', author, vols, names: [...new Set([norm(name), norm(alt)])].filter(Boolean),
    titles: `|${vols.map(([, es, en]) => `${norm(es)}|${norm(en)}`).join('|')}|`,
  });
  const fixed = (s) => {
    const f = fixes[s[0]];
    if (!f) return read(s);
    const off = [...(f.quitar || []), ...(f.poner || []).map((v) => v[0])];
    const vols = [...s[4].filter((v) => !off.includes(v[0])), ...(f.poner || [])].sort((a, b) => a[0] - b[0]);
    return { ...read([s[0], f.nombre || s[1], s[2], s[3], vols]), skip: f.quitar || [] };
  };
  const mine = extras.map(read);
  list = [...mine, ...wikidata.map(fixed).filter((s) => !mine.some((m) => sameAuthor(m.author, s.author) && (sameName(m.alt || m.name, s.alt) || sameName(m.name, s.name))))];
  return list;
};

export const byKey = (key) => all().find((s) => s.key === key) || null;

// Por nombre de saga (en cualquier orden de palabras) o por el título de uno de sus tomos.
export function matching(raw, max = 3) {
  const q = norm(raw), words = q.split(' ').filter((w) => !/^(de|del|la|el|los|las|y|the|of|and|saga|serie|trilogia)$/.test(w));
  if (q.length < 3 || !words.length) return [];
  const rank = (s) => {
    if (s.names.some((n) => n === q || sameName(n, q))) return 4;
    if (s.names.some((n) => n.startsWith(q))) return 3;
    if (s.names.some((n) => words.every((w) => (w.length < 4 ? ` ${n} `.includes(` ${w} `) : ` ${n}`.includes(` ${w}`))))) return 2;
    return s.titles.includes(`|${q}|`) || (q.length > 6 && s.titles.includes(`|${q}`)) ? 1 : 0;
  };
  return all().map((s) => [rank(s), s]).filter(([r]) => r).sort((a, b) => b[0] - a[0]).slice(0, max).map(([, s]) => s);
}

// Saga y tomo de un libro: el título exacto y el mismo autor.
export function ofBook(title, author) {
  const t = norm(title);
  if (!t || !author) return null;
  for (const s of all()) {
    if (!s.titles.includes(`|${t}|`) || !sameAuthor(s.author, author)) continue;
    const v = s.vols.find(([, es, en]) => norm(es) === t || norm(en) === t);
    if (v) return { ...s, vol: v[0] };
  }
  return null;
}

// Tomos del catálogo cuyo título es lo buscado (o empieza así), como resultados de búsqueda.
export function volumesTitled(raw, max = 3) {
  const q = norm(raw), out = [];
  if (q.length < 5) return out;
  const fits = (t) => { const n = norm(t); return n === q || (q.length > 6 && n.startsWith(q)); };
  for (const s of all()) {
    if (!s.titles.includes(`|${q}`)) continue;
    for (const [vol, es, en, cover] of s.vols) if (fits(es) || fits(en)) out.push({ title: es || en, author: s.author, saga: s.name, sagaAlt: s.alt, vol, publisher: '', year: '', description: '', isbn: '', cover: cover || '' });
  }
  return out.sort((a, b) => (norm(b.title) === q) - (norm(a.title) === q)).slice(0, max);
}

export const named = (name, author) => all().find((s) => (sameName(s.name, name) || sameName(s.alt, name)) && (!author || sameAuthor(s.author, author))) || null;

// Completa la saga de un resultado de búsqueda o traduce su nombre. «sagaAlt» es el otro nombre, por si ya se guardó con él.
export function inSpanish(b) {
  const s = b.saga ? named(b.saga, b.author) : ofBook(b.title, b.author);
  return s ? { ...b, saga: s.name, sagaAlt: b.saga && b.saga !== s.name ? b.saga : s.alt, vol: b.vol ?? s.vol ?? null } : b;
}
