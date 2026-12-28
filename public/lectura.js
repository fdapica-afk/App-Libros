// Reto y resumen del año. «readOn» es el día en que se terminó un libro («2026-05-12») o solo el año («2026»).
const yearOf = (b) => (b.read === 'read' && b.readOn ? Number(b.readOn.slice(0, 4)) : null);

export function resumen(books, sagas, year) {
  const read = books.filter((b) => yearOf(b) === year).sort((a, b) => (a.readOn < b.readOn ? -1 : 1));
  const months = Array(12).fill(0), authors = new Map();
  for (const b of read) {
    if (b.readOn.length > 4) months[Number(b.readOn.slice(5, 7)) - 1] += 1;
    if (b.author) authors.set(b.author, (authors.get(b.author) || 0) + 1);
  }
  const [author, times] = [...authors].sort((a, b) => b[1] - a[1])[0] || [];
  return {
    read, months,
    author: times > 1 ? { name: author, n: times } : null,
    best: read.filter((b) => b.rating >= 4).sort((a, b) => b.rating - a.rating).slice(0, 6),
    // Terminadas este año: con el total indicado, todos sus tomos leídos y alguno de ellos este año, pero ninguno después.
    done: sagas.filter((s) => {
      const vols = books.filter((b) => b.sagaId === s.id && b.read === 'read'), ys = vols.map(yearOf);
      return s.total && Array.from({ length: s.total }, (_, i) => i + 1).every((n) => vols.some((b) => b.vol === n)) && Math.max(...ys.map((y) => y || 0)) === year;
    }),
  };
}

// Cómo va el reto respecto al ritmo que haría falta para cumplirlo.
export function ritmo(n, goal, year, now = new Date()) {
  const left = goal - n;
  if (left <= 0) return left ? `Reto conseguido, con ${-left} de más.` : '¡Reto conseguido!';
  if (year < now.getFullYear()) return left === 1 ? 'Faltó 1 libro.' : `Faltaron ${left} libros.`;
  if (year > now.getFullYear()) return `Empieza el 1 de enero de ${year}.`;
  const start = new Date(year, 0, 1), end = new Date(year + 1, 0, 1), ahead = n - Math.floor((goal * (now - start)) / (end - start));
  const rest = left === 1 ? 'Te falta 1 libro.' : `Te faltan ${left} libros.`;
  return `${rest} ${ahead > 0 ? `Vas ${ahead} por delante del ritmo.` : ahead < 0 ? `Vas ${-ahead} por detrás del ritmo.` : 'Vas justo al ritmo.'}`;
}

const load = (src) => new Promise((ok) => { const i = new Image(), t = setTimeout(() => ok(null), 8000), end = (x) => { clearTimeout(t); ok(x); }; i.onload = () => end(i); i.onerror = () => end(null); i.src = src; });

// Reparte un texto en líneas que quepan, como mucho «max».
function lines(x, text, w, max) {
  const out = [''];
  for (const word of text.split(/\s+/)) {
    const t = `${out.at(-1)} ${word}`.trim();
    if (x.measureText(t).width <= w || !out.at(-1)) out[out.length - 1] = t; else out.push(word);
  }
  if (out.length > max) { out.length = max; out[max - 1] += '…'; }
  return out;
}

// Imagen para compartir, con la decoración de la época. No lleva el nombre de la biblioteca ni comentarios.
export async function imagen({ year, r, goal, epoca, books }) {
  const W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'), st = getComputedStyle(document.body);
  c.width = W; c.height = H;
  const tone = (l) => `hsl(${st.getPropertyValue('--h')} ${st.getPropertyValue('--s')} ${l}%)`, gold = st.getPropertyValue('--accent').trim() || '#efcf55';
  const [garland, trim, covers] = await Promise.all([load(`deco/guirnalda-${epoca}.svg`), load(`deco/canto-${epoca}.svg`), Promise.all(books.map((b) => (b.src ? load(b.src) : null))),
    ...['800 90px Fraunces', '600 40px Fraunces', 'italic 600 44px "Cormorant Garamond"', '500 34px "Alegreya Sans"'].map((f) => document.fonts.load(f).catch(() => {}))]);
  x.fillStyle = tone(16); x.fillRect(0, 0, W, H);
  for (let i = 0; i < W; i += 120) { x.fillStyle = tone(9); x.fillRect(i, 0, 4, H); }
  const g = x.createRadialGradient(W / 2, 0, 0, W / 2, 0, 900); g.addColorStop(0, '#ffffff22'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '800 84px Fraunces, serif'; x.fillText(`Mi ${year} en libros`, W / 2, 128);
  x.fillStyle = gold; x.font = '800 132px Fraunces, serif'; x.fillText(String(r.read.length), W / 2, 272);
  x.fillStyle = '#f6f0df'; x.font = 'italic 600 46px "Cormorant Garamond", serif';
  x.fillText(`${r.read.length === 1 ? 'libro leído' : 'libros leídos'}${goal ? `, de una meta de ${goal}` : ''}`, W / 2, 328);

  const shelf = (y, from) => {
    const list = books.slice(from, from + 3), w = 216, h = 324, gap = 54, left = (W - list.length * w - (list.length - 1) * gap) / 2;
    if (garland) for (let i = 0; i < W; i += 390) x.drawImage(garland, i, y - h - 92, 390, 111);
    list.forEach((b, i) => {
      const px = left + i * (w + gap), py = y - h, img = covers[from + i];
      x.save(); x.shadowColor = '#000a'; x.shadowBlur = 22; x.shadowOffsetX = 8; x.fillStyle = b.color[0]; x.fillRect(px, py, w, h); x.restore();
      if (img) { const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, px, py, w, h); }
      else { x.fillStyle = b.color[1]; x.font = '600 30px Fraunces, serif'; lines(x, b.title, w - 30, 6).forEach((t, n) => x.fillText(t, px + w / 2, py + 60 + n * 36, w - 24)); }
    });
    x.fillStyle = tone(33); x.fillRect(0, y, W, 10); x.fillStyle = tone(20); x.fillRect(0, y + 10, W, 40);
    if (trim) for (let i = 0; i < W; i += 128) x.drawImage(trim, i, y + 12, 128, 36);
  };
  if (books.length) shelf(766, 0);
  if (books.length > 3) shelf(1186, 3);

  const facts = [r.done.length && `Sagas terminadas: ${r.done.map((s) => s.name).join(', ')}`, r.author && `Más leído: ${r.author.name}`].filter(Boolean);
  x.fillStyle = '#f6f0df'; x.font = '500 36px "Alegreya Sans", sans-serif';
  const room = books.length > 3 ? 2 : 6, start = books.length > 3 ? 1284 : 900;
  facts.flatMap((f) => lines(x, f, W - 120, books.length > 3 ? 1 : 3)).slice(0, room).forEach((t, i) => x.fillText(t, W / 2, start + i * 46, W - 80));
  return new Promise((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('No se ha podido crear la imagen.'))), 'image/jpeg', 0.92); });
}
