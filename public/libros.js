// Comparar títulos y autores. Lo usan la app y el servidor.
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const surname = (a) => norm(String(a || '').split(',')[0]).split(' ').pop();
export const sameAuthor = (a, b) => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (` ${x} `.includes(` ${surname(b)} `) || ` ${y} `.includes(` ${surname(a)} `));
};

const code = (b) => String(b.isbn || '').replace(/[^\dXx]/g, '').toUpperCase();
// El mismo libro: igual ISBN, o igual título sin que los autores se contradigan.
export const sameBook = (a, b) => (!!code(a) && code(a) === code(b)) || (!!norm(a.title) && norm(a.title) === norm(b.title) && (!norm(a.author) || !norm(b.author) || sameAuthor(a.author, b.author)));

// Nombre para una saga encontrada con otro nombre: lo escrito, sin las palabras del autor. Vacío si no queda nada.
export function sagaTyped(q, author) {
  const who = norm(author).split(' ');
  return q.trim().split(/\s+/).filter((w) => norm(w) && !(w.length > 2 && who.includes(norm(w)))).join(' ');
}

// Lo que cambia entre dos versiones de un libro o una saga. Vacío y sin valor cuentan igual.
export function changes(old, now) {
  const v = (x) => JSON.stringify(x ?? '');
  return Object.fromEntries([...new Set([...Object.keys(old), ...Object.keys(now)])].filter((k) => k !== 'id' && v(old[k]) !== v(now[k])).map((k) => [k, now[k] ?? null]));
}
