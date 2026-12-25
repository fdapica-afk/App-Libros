// Época del año con la que se viste la librería. Solo depende de la fecha, así que es igual en todas las bibliotecas.
// Cada una tiene sus dibujos en deco/ (scripts/decorado.py) y sus colores en style.css (clase «e-…»). Adornos: [dibujo, ancho].
export const EPOCAS = {
  navidad: [['vela', 62], ['bola', 80], ['farol', 84], ['taza', 96]],
  invierno: [['muneco', 80], ['abeto', 76], ['taza', 96], ['farol', 84]],
  primavera: [['tulipanes', 76], ['pajarera', 72], ['planta', 80], ['huevo', 72]],
  verano: [['girasol', 76], ['faro', 64], ['caracola', 84], ['planta', 80]],
  otono: [['calabazas', 104], ['buho', 72], ['setas', 88], ['taza', 96]],
  halloween: [['calabaza-cara', 88], ['gato', 80], ['pocion', 66], ['vela', 62]],
  carnaval: [['mascara', 92], ['arlequin', 96], ['farol', 84]],
  libro: [['rosa', 60], ['libro-abierto', 104], ['vela', 62], ['planta', 80]],
};

// Domingo de Resurrección (algoritmo gregoriano anónimo).
function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}

export function epoca(d = new Date()) {
  const n = (d.getMonth() + 1) * 100 + d.getDate();
  if (n >= 1201 || n <= 106) return 'navidad';
  if (n >= 1024 && n <= 1101) return 'halloween';
  if (n >= 420 && n <= 423) return 'libro';
  const faltan = (pascua(d.getFullYear()) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5;
  if (faltan >= 42 && faltan <= 52) return 'carnaval'; // de Jueves Lardero al domingo de Piñata
  return n < 321 ? 'invierno' : n < 621 ? 'primavera' : n < 923 ? 'verano' : 'otono';
}

export function vestir() {
  const e = epoca(), c = document.body.classList;
  c.remove(...Object.keys(EPOCAS).filter((x) => x !== e).map((x) => `e-${x}`)); c.add(`e-${e}`);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--barra').trim();
  return EPOCAS[e];
}
