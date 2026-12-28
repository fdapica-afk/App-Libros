// Próximos tomos ya anunciados en español (lanzamientos.json) de las sagas de una biblioteca, sea cual sea.
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const core = (s) => norm(s).replace(/^((the|a|an|el|la|los|las|saga|serie|trilogia|de|del) )+/, '').replace(/ (series|saga|trilogy|trilogia|serie)$/, '');
const surname = (a) => norm(String(a || '').split(',')[0]).split(' ').pop();

export const clave = (l) => `${core(l.saga[0])}:${l.tomo}:${l.dia}`;

// Lo que aún no está apuntado con esa fecha. «book» es el tomo, si ya existe en la biblioteca.
export function propuestas(list, sagas, books, today, hidden = []) {
  const out = [];
  for (const l of list) {
    if (l.dia < today || hidden.includes(clave(l))) continue;
    const s = sagas.find((x) => l.saga.some((n) => core(n) === core(x.name)) && (!x.author || ` ${norm(x.author)} `.includes(` ${surname(l.autor)} `)));
    if (!s) continue;
    const book = books.find((b) => b.sagaId === s.id && b.vol === l.tomo) || books.find((b) => norm(b.title) === norm(l.titulo));
    if (book && (book.status === 'have' || book.release === l.dia)) continue;
    out.push({ ...l, s, book, clave: clave(l) });
  }
  return out.sort((a, b) => (a.dia < b.dia ? -1 : 1));
}
