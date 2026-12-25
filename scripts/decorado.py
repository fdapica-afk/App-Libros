"""Dibuja los adornos de la librería en public/deco/. Se ejecuta a mano: python3 scripts/decorado.py"""
import math, os, random

OUT = 'public/deco/'
os.makedirs(OUT, exist_ok=True)


def save(name, w, h, body, defs=''):
    open(f'{OUT}{name}.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">' + (f'<defs>{defs}</defs>' if defs else '') + body + '</svg>\n')


def grad(i, stops, kind='linear', extra='x1="0" y1="0" x2="1" y2="0"'):
    return f'<{kind}Gradient id="{i}" {extra}>' + ''.join(f'<stop offset="{o}" stop-color="{c}"' + (f' stop-opacity="{a[0]}"' if a else '') + '/>' for o, c, *a in stops) + f'</{kind}Gradient>'


GLOW = grad('g', [(0, '#fff3c4'), (.18, '#ffd36b', .95), (.45, '#ffb93f', .28), (1, '#ffb93f', 0)], 'radial', '')
r1 = lambda v: f'{v:.1f}'


def leaf(x, y, a, s, c, vein='#0003'):
    return f'<g transform="translate({r1(x)} {r1(y)}) rotate({r1(a)}) scale({s:.2f})"><path d="M0 0C4-7 12-8 18 0 12 8 4 7 0 0Z" fill="{c}"/><path d="M1 0H16" stroke="{vein}"/></g>'


def tiled(w, draw, xs):
    """Repite en los bordes lo que se sale, para que el dibujo case consigo mismo."""
    return ''.join(draw(x + d) for x in xs for d in ((0, w) if x < 30 else (0, -w) if x > w - 30 else (0,)))


def garland(name):
    random.seed(7)
    w, h = 260, 74
    y = lambda x: 12 + 32 * math.sin(math.pi * ((x % w) / w))
    body = []
    for shade, n, size in (('#1d4227', 150, 17), ('#2f5f36', 190, 15), ('#54824a', 110, 12)):
        d = ''
        for _ in range(n):
            x, a, l = random.uniform(-14, w + 14), random.uniform(0, math.tau), random.uniform(size * .6, size)
            d += f'M{r1(x)} {r1(y(x) + random.uniform(-4, 5))}l{r1(math.cos(a) * l)} {r1(math.sin(a) * l * .85)}'
        body.append(f'<path d="{d}" stroke="{shade}" stroke-width="1.7" stroke-linecap="round" fill="none"/>')
    for x in (34, 92, 151, 214):
        for dx, dy in ((0, 0), (6, 3), (1, 7)):
            body.append(f'<circle cx="{x + dx}" cy="{r1(y(x) + dy + 2)}" r="3.6" fill="#a3182b"/><circle cx="{x + dx - 1}" cy="{r1(y(x) + dy + 1)}" r="1" fill="#ff9c96"/>')
    bow = lambda x: f'<g transform="translate({x} 12)" fill="#c79a35" stroke="#7b5a17" stroke-width=".7"><path d="M0 2C-6 14-12 24-9 34L-3 29 0 6 3 29 9 34C12 24 6 14 0 2Z"/><path d="M0 0C-8-11-22-10-20 0-19 9-7 8 0 0 8-11 22-10 20 0 19 9 7 8 0 0Z" fill="#e3bd55"/><circle r="4" fill="#c79a35"/></g>'
    body.append(bow(0) + bow(w))
    for x in range(13, w, 26):
        body.append(f'<circle cx="{x}" cy="{r1(y(x) + 7 + (x % 3) * 3)}" r="11" fill="url(#g)"/>')
    save(name, w, h, ''.join(body), GLOW)


garland('guirnalda-navidad')

# Cenefa del canto de la balda.
b = ''
for x, a in ((21, 200), (43, -20)):
    b += f'<g transform="translate({x} 9) rotate({a})"><path d="M0 0C2-2 3-5 5-4 6-6 9-6 10-4 13-5 15-3 18 0 15 3 13 5 10 4 9 6 6 6 5 4 3 5 2 2 0 0Z" fill="#c9a548"/><path d="M1 0H16" stroke="#5e4812"/></g>'
b += ''.join(f'<circle cx="{x}" cy="{y}" r="2.7" fill="#b3202f"/><circle cx="{x - .8}" cy="{y - .8}" r=".8" fill="#ffaea6"/>' for x, y in ((29.5, 10.5), (34.5, 10.5), (32, 6.5)))
save('canto-navidad', 64, 18, b)

# Adornos de pie, apoyados en el borde de abajo.
save('vela', 62, 112, '<circle cx="31" cy="30" r="30" fill="url(#g)"/><path d="M6 52V104C6 114 56 114 56 104V52Z" fill="url(#c)"/><path d="M12 58C14 74 10 84 14 96M50 60C47 70 51 78 49 84" stroke="#fff8" stroke-width="3" stroke-linecap="round" fill="none"/><ellipse cx="31" cy="52" rx="25" ry="7" fill="#fff3d6"/><ellipse cx="31" cy="53" rx="15" ry="3.6" fill="#f2cf8d"/><path d="M31 53V42" stroke="#3a2a1a" stroke-width="2"/><path d="M31 14C40 28 40 40 31 44 22 40 22 28 31 14Z" fill="#ffb52e"/><path d="M31 26C36 33 35 40 31 42 27 40 26 33 31 26Z" fill="#fff6cf"/>',
     GLOW + grad('c', [(0, '#d9c49c'), (.35, '#fbeccb'), (.7, '#efdcb2'), (1, '#b89f74')]))
ribs = ''.join(f'<ellipse cx="42" cy="54" rx="{r}" ry="38" />' for r in (12, 25, 36)) + ''.join(f'<path d="M{42 - w} {y}Q42 {y + 7} {42 + w} {y}"/>' for y, w in ((28, 29), (40, 36), (54, 39), (68, 36), (80, 28)))
save('farol', 84, 100, f'<circle cx="42" cy="54" r="42" fill="url(#g)" opacity=".7"/><ellipse cx="42" cy="54" rx="39" ry="38" fill="url(#p)"/><g fill="none" stroke="#b98f4a" stroke-opacity=".55">{ribs}</g><path d="M31 15H53V20H31ZM30 89H54V99H30Z" fill="#8a6428"/>',
     GLOW + grad('p', [(0, '#fff9df'), (.55, '#fbe0a0'), (1, '#c99b52')], 'radial', ''))
random.seed(3)
leaves = ''.join(leaf(40 + random.uniform(-8, 8), 58 + random.uniform(-6, 4), a + random.uniform(-9, 9), s, c) for s, c, step, off in ((2.3, '#2d5a34', 26, 0), (1.9, '#41763f', 30, 12), (1.35, '#6a9b52', 36, 5)) for a in range(-190 + off, 15, step))
save('planta', 80, 112, leaves + '<path d="M18 70H62L56 110H24Z" fill="url(#t)"/><rect x="14" y="62" width="52" height="12" rx="2" fill="url(#t)"/><path d="M18 74H62" stroke="#0004" stroke-width="2"/>',
     grad('t', [(0, '#8f4527'), (.35, '#d07a4c'), (.7, '#b95f36'), (1, '#713318')]))
scales = ''
for row in range(11):
    yy = 88 - row * 7.6
    half = 28 * math.sqrt(max(0, 1 - ((yy - 58) / 44) ** 2)) if yy < 58 else 28 * math.sqrt(max(0, 1 - ((yy - 58) / 34) ** 2))
    n = max(1, round(half / 6))
    for i in range(-n, n + 1):
        x = 36 + (i + (row % 2) / 2) * 11.5
        scales += f'<path d="M{r1(x - 7)} {r1(yy - 6)}Q{r1(x)} {r1(yy + 10)} {r1(x + 7)} {r1(yy - 6)}Q{r1(x)} {r1(yy - 11)} {r1(x - 7)} {r1(yy - 6)}Z"/>'
save('huevo', 72, 112, f'<path d="M36 14C54 14 64 42 64 60 64 80 52 92 36 92S8 80 8 60C8 42 18 14 36 14Z" fill="url(#e)"/><g clip-path="url(#k)" fill="url(#s)" stroke="#3d0b10" stroke-width=".9">{scales}</g><path d="M36 14C54 14 64 42 64 60 64 80 52 92 36 92S8 80 8 60C8 42 18 14 36 14Z" fill="url(#h)"/><path d="M12 78C16 98 56 98 60 78M36 94V104M18 110Q36 98 54 110" stroke="#c9a548" stroke-width="4" stroke-linecap="round" fill="none"/>',
     grad('e', [(0, '#5a1016'), (1, '#8a1f1f')]) + grad('s', [(0, '#e2572f'), (.6, '#a3222a'), (1, '#5a1020')], 'linear', 'x1="0" y1="0" x2="0" y2="1"')
     + grad('h', [(0, '#ffe0a0', .55), (.5, '#ffe0a0', 0), (1, '#1a0006', .6)], 'radial', 'cx=".35" cy=".3" r=".8"') + '<clipPath id="k"><path d="M36 14C54 14 64 42 64 60 64 80 52 92 36 92S8 80 8 60C8 42 18 14 36 14Z"/></clipPath>')
random.seed(5)
snow = ''.join(f'<circle cx="{r1(40 + random.uniform(-27, 27))}" cy="{r1(46 + random.uniform(-27, 20))}" r="{random.choice(["1", "1.4", "1.8"])}"/>' for _ in range(26))
save('bola', 80, 108, f'<circle cx="40" cy="46" r="36" fill="url(#b)"/><path d="M9 62C20 54 32 60 42 57S64 56 72 61C66 76 54 82 40 82S14 76 9 62Z" fill="#eef4f6"/><path d="M40 22L52 42H46L57 60H23L34 42H28Z" fill="#3b7a4a"/><path d="M37 60H43V66H37Z" fill="#6a4526"/><g fill="#fff">{snow}</g><circle cx="40" cy="46" r="36" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/><path d="M15 36C18 24 26 17 34 15" stroke="#fff" stroke-opacity=".8" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M14 80H66L72 106H8Z" fill="url(#w)"/><path d="M12 90H68" stroke="#d9b45a" stroke-width="2"/>',
     grad('b', [(0, '#a9cfe0', .75), (.7, '#4d86a5', .75), (1, '#1d4660', .85)], 'radial', '') + grad('w', [(0, '#4a2b18'), (.4, '#8a5530'), (1, '#3a2012')]))
pile = ''.join(f'<rect x="{x}" y="{y}" width="{w}" height="15" rx="2" fill="{c}"/><rect x="{x}" y="{y}" width="{w}" height="4" rx="2" fill="#fff" opacity=".18"/><path d="M{x + 9} {y}V{y + 15}M{x + w - 9} {y}V{y + 15}" stroke="#e3c263" stroke-width="2"/>' for x, y, w, c in ((2, 97, 92, '#7a2946'), (7, 81, 84, '#28507a'), (4, 65, 80, '#b5702c')))
save('taza', 96, 112, pile + '<path d="M62 40C78 36 78 58 60 56" stroke="#ece2cf" stroke-width="5" fill="none"/><path d="M26 34H64L60 64H30Z" fill="url(#m)"/><ellipse cx="45" cy="34" rx="19" ry="5" fill="#fff8e8"/><ellipse cx="45" cy="34.6" rx="15" ry="3.4" fill="#5b3218"/><path d="M38 26C33 18 43 14 38 5M51 26C46 18 56 14 51 5" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round" fill="none"/>',
     grad('m', [(0, '#c9bda5'), (.35, '#fff7e6'), (1, '#b8a98c')]))
arm = '<path d="M20 20V3M20 9L15 4M20 9L25 4M20 14L15.500 10M20 14L24.500 10"/>'
save('copo', 40, 40, '<g stroke="#eefaf2" stroke-width="2" stroke-linecap="round" fill="none">' + ''.join(f'<g transform="rotate({a} 20 20)">{arm}</g>' for a in range(0, 360, 60)) + '</g>')

# Guirnaldas, cenefas y adornos de las demás épocas del año (las fechas están en public/epoca.js).
SAG = lambda x, w=260: 12 + 32 * math.sin(math.pi * ((x % w) / w))


def flower(x, y, s, c, mid='#f3c64e', n=5):
    return f'<g transform="translate({r1(x)} {r1(y)}) scale({s})">' + ''.join(f'<ellipse cy="-5.200" rx="3.700" ry="5" fill="{c}" stroke="#0002" stroke-width=".5" transform="rotate({k * 360 // n})"/>' for k in range(n)) + f'<circle r="2.700" fill="{mid}"/></g>'


def rose(x, y, s=1.0, c=('#7d1022', '#b51f35', '#dd4a58')):
    return f'<g transform="translate({r1(x)} {r1(y)}) scale({s})"><circle r="9" fill="{c[0]}"/><path d="M-8-2C-6-10 6-10 8-2 9 5 2 9-3 7-8 6-9 2-8-2Z" fill="{c[1]}"/><path d="M-5-2C-3-7 5-6 5-1 5 4-1 5-3 3" fill="{c[2]}"/><path d="M-2 0C-1-3 3-2 2 1M-7 3C-3 8 4 7 7 2" stroke="{c[0]}" stroke-width="1.300" fill="none" stroke-linecap="round"/></g>'


def oak(x, y, a, s, c):
    return f'<g transform="translate({r1(x)} {r1(y)}) rotate({r1(a)}) scale({s:.2f})"><path d="M0 0C1-4 4-5 6-3 6-8 11-9 12-5 14-8 18-6 17-3 20-3 22-1 23 0 22 1 20 3 17 3 18 6 14 8 12 5 11 9 6 8 6 3 4 5 1 4 0 0Z" fill="{c}"/><path d="M-4 0H19M6 0 9-4M6 0 9 4M12 0 15-3M12 0 15 3" stroke="#0004" stroke-width=".8" fill="none"/></g>'


def pumpkin(x, y, s, face=False):
    ribs = ''.join(f'<ellipse cx="{dx}" cy="0" rx="{rx}" ry="{ry}" fill="{c}"/>' for dx, rx, ry, c in ((-19, 15, 19, '#b9500f'), (19, 15, 19, '#a8440c'), (-10, 14, 22, '#d9691a'), (10, 14, 22, '#c95c14'), (0, 11, 23, '#ee8427')))
    eyes = '<g fill="#ffe27a" stroke="#7a2c05" stroke-width="1.200"><path d="M-17-3L-10-13-4-3ZM17-3L10-13 4-3ZM-3 3L0-2 3 3Z"/><path d="M-21 6Q0 13 21 6 15 18 7 18L5 14 1 18H-5L-8 14-11 17Q-18 14-21 6Z"/></g>' if face else ''
    return f'<g transform="translate({x} {y}) scale({s})"><path d="M-3-20C-3-29 2-32 8-33L10-28C5-27 4-24 5-19Z" fill="#5c7038"/>{ribs}<path d="M-14-14C-19-6-19 6-14 14" stroke="#fff" stroke-opacity=".25" stroke-width="3" stroke-linecap="round" fill="none"/>{eyes}</g>'


BAT = '<path d="M0-3L-3-7-4-2C-9-9-16-9-21-6-17-4-16 0-16 4-12 1-9 2-7 6-5 3-2 4 0 8 2 4 5 3 7 6 9 2 12 1 16 4 16 0 17-4 21-6 16-9 9-9 4-2L3-7Z"/>'


def guirnalda(name, cord, below='', leaves=(), extra=lambda: '', lights=True, oaks=False, n=46):
    random.seed(11)
    w, h = 260, 74
    b = [below, '<path d="M' + 'L'.join(f'{x} {r1(SAG(x))}' for x in range(0, w + 1, 10)) + f'" stroke="{cord}" stroke-width="2" fill="none"/>']
    for i in range(n if leaves else 0):
        x, c = i * w / n, random.choice(leaves)
        a, s = (random.uniform(20, 160) if i % 3 else random.uniform(200, 340)), random.uniform(.65, 1.05)
        b.append(tiled(w, lambda q: (oak if oaks else leaf)(q, SAG(q), a, s, c), [x]))
    b.append(extra())
    if lights:
        b += [f'<circle cx="{x}" cy="{r1(SAG(x) + 7 + (x % 3) * 3)}" r="11" fill="url(#g)"/>' for x in range(13, w, 26)]
    save('guirnalda-' + name, w, h, ''.join(b), GLOW if lights else '')


def pino_nevado():
    b = ''
    for shade, n, size in (('#1d3b44', 150, 17), ('#35606a', 180, 15), ('#6c98a0', 90, 12)):
        d = ''
        for _ in range(n):
            x, a, l = random.uniform(-14, 274), random.uniform(0, math.tau), random.uniform(size * .6, size)
            d += f'M{r1(x)} {r1(SAG(x) + random.uniform(-4, 5))}l{r1(math.cos(a) * l)} {r1(math.sin(a) * l * .85)}'
        b += f'<path d="{d}" stroke="{shade}" stroke-width="1.700" stroke-linecap="round" fill="none"/>'
    b += '<g fill="#f1f8fc">' + tiled(260, lambda q: f'<ellipse cx="{r1(q)}" cy="{r1(SAG(q) - 5)}" rx="11" ry="3.600"/>', range(0, 260, 20)) + '</g>'
    b += tiled(260, lambda q: f'<path d="M{q - 2.5} {r1(SAG(q) + 2)}h5l-2.500 {14 + q % 9}Z" fill="#cfeaf7" fill-opacity=".85"/>', range(10, 260, 27))
    return b


guirnalda('invierno', '#35606a', extra=pino_nevado)
guirnalda('primavera', '#5d4a2c', leaves=['#6d9b4e', '#8ab862', '#527f3f', '#a5c97c'],
          extra=lambda: tiled(260, lambda q: flower(q, SAG(q) + (q % 5) * 2 - 2, 1 + (q % 3) * .16, ('#f7b6c8', '#fff3f4', '#ef8fab')[q % 3]), range(4, 260, 19)), lights=False)
guirnalda('verano', '#5d4a2c', leaves=['#2f6b3c', '#458a48', '#24552f', '#6aa353'],
          extra=lambda: tiled(260, lambda q: f'<g transform="translate({q} {r1(SAG(q) + 13)}) rotate({q % 40 - 20})"><path d="M0-10C7-8 9 5 3 10L0 13-3 10C-9 5-7-8 0-10Z" fill="#f5cf3a"/><path d="M-3-5C-5-1-5 3-3 6" stroke="#fff6b8" stroke-width="2" stroke-linecap="round" fill="none"/></g>', range(22, 260, 43))
          + tiled(260, lambda q: flower(q, SAG(q) + 1, .85, '#fffdf4'), range(2, 260, 43)))
guirnalda('otono', '#4d3018', leaves=['#c4561c', '#e08a2c', '#9c3418', '#d9a93c', '#7d4a20'], oaks=True, n=40,
          extra=lambda: tiled(260, lambda q: ''.join(f'<circle cx="{q + dx}" cy="{r1(SAG(q) + dy + 4)}" r="3.400" fill="#c8321e"/><circle cx="{q + dx - 1}" cy="{r1(SAG(q) + dy + 3)}" r="1" fill="#ffc2a0"/>' for dx, dy in ((0, 0), (6, 3), (1, 7))), (34, 92, 151, 214)))


def telas():
    web = ''
    for m in (1, -1):
        o = 0 if m == 1 else 260
        P = [(math.cos(a) * m, math.sin(a)) for a in (0.02, .4, .8, 1.2, 1.55)]
        web += ''.join(f'<path d="M{o} 0L{r1(o + px * 62)} {r1(py * 62)}"/>' for px, py in P)
        for r in (15, 29, 43, 56):
            web += f'<path d="M{r1(o + P[0][0] * r)} {r1(P[0][1] * r)}' + ''.join(f'Q{r1(o + (p[0] + q[0]) * r * .42)} {r1((p[1] + q[1]) * r * .42)} {r1(o + q[0] * r)} {r1(q[1] * r)}' for p, q in zip(P, P[1:])) + '"/>'
    return f'<g stroke="#e8e2f2" stroke-opacity=".6" fill="none">{web}</g>'


guirnalda('halloween', '#2a1c30', below=telas(), extra=lambda: '<path d="M130 44V60" stroke="#e8e2f2" stroke-opacity=".6"/><g stroke="#120a16" stroke-width="1.300" fill="#120a16"><path d="M130 62L121 57 118 62M130 62L139 57 142 62M130 64L121 68 119 73M130 64L139 68 141 73" fill="none"/><circle cx="130" cy="64" r="5"/></g>'
          + ''.join(pumpkin(x, r1(SAG(x) + 12), .36, True) for x in (62, 100, 160, 198)) + ''.join(f'<g transform="translate({x} {y}) scale(.7) rotate({a})" fill="#120a16" stroke="#a98bc9" stroke-width=".6">{BAT}</g>' for x, y, a in ((86, 14, -8), (176, 14, 8))))


def banderines():
    cs, b = ['#e8455a', '#f2b731', '#35a99a', '#7d5bd0', '#ef7f3a'], ''
    for i in range(10):
        x0, x1 = i * 26, i * 26 + 26
        b += f'<path d="M{x0 + 1} {r1(SAG(x0 + .01) if i else 12)}L{x1 - 1} {r1(SAG(x1 - .01))}L{x0 + 13} {r1(SAG(x0 + 13) + 29)}Z" fill="{cs[i % 5]}"/><circle cx="{x0 + 13}" cy="{r1(SAG(x0 + 13) + 9)}" r="3" fill="#fff" fill-opacity=".7"/>'
    for x, c in ((0, '#f2b731'), (260, '#f2b731')):
        b += f'<path d="M{x} 8' + ''.join(f'q{9 if k % 2 else -9} 5 0 10' for k in range(6)) + f'" stroke="{c}" stroke-width="4" stroke-linecap="round" fill="none"/>'
    return b


guirnalda('carnaval', '#f6e7c0', extra=banderines)
guirnalda('libro', '#4d3b22', leaves=['#3c6b3b', '#4f8048', '#2c5531', '#6d9554'],
          extra=lambda: tiled(260, lambda q: rose(q, SAG(q) + 3, .95 if q % 2 else .75), range(1, 260, 37)))

G = '#d2ae52'
save('canto-invierno', 64, 18, ''.join(f'<g transform="translate({x} 9) scale({s})" stroke="#d9ecf5" stroke-width="1.500" stroke-linecap="round">' + ''.join(f'<path d="M0 0V-7M0-4L-2-6M0-4L2-6" transform="rotate({a})" fill="none"/>' for a in range(0, 360, 60)) + '</g>' for x, s in ((16, 1), (48, .75))) + '<g fill="#d9ecf5"><circle cx="32" cy="9" r="1.500"/><circle cx="0" cy="9" r="1.500"/><circle cx="64" cy="9" r="1.500"/></g>')
save('canto-primavera', 64, 18, ''.join(leaf(x, 9, a, .5, '#a5c97c') for x in (16, 48) for a in (-15, 165)) + flower(16, 9, .8, '#f7b6c8') + flower(48, 9, .8, '#fff3f4'))
save('canto-verano', 64, 18, f'<path d="M0 12C6 12 8 4 15 4 21 4 21 11 16 11 21 14 26 12 32 12 38 12 40 4 47 4 53 4 53 11 48 11 53 14 58 12 64 12" stroke="{G}" stroke-width="1.800" fill="none" stroke-linecap="round"/>')
save('canto-otono', 64, 18, oak(6, 9, -12, .85, '#d9983a') + '<g transform="translate(46 9)"><path d="M-6 0C-6 6-2 8 0 9 2 8 6 6 6 0Z" fill="#c88a3c"/><path d="M-7 0C-7-6 7-6 7 0Z" fill="#7d4a20"/><path d="M0-5V-8" stroke="#7d4a20" stroke-width="1.600"/></g>')
save('canto-halloween', 64, 18, f'<g fill="#e39a3a"><g transform="translate(20 9) scale(.62)">{BAT}</g><path d="M50 2A7 7 0 1 0 55 13 6 6 0 0 1 50 2Z"/><circle cx="38" cy="6" r="1.200"/><circle cx="41" cy="12" r="1"/></g>')
save('canto-carnaval', 64, 18, ''.join(f'<path d="M{x} 9L{x + 8} 1 {x + 16} 9 {x + 8} 17Z" fill="{c}"/>' for x, c in ((0, '#e8455a'), (16, '#f2b731'), (32, '#35a99a'), (48, '#7d5bd0'))))
save('canto-libro', 64, 18, f'<path d="M16 5C12 2 7 2 4 3V14C7 13 12 13 16 16 20 13 25 13 28 14V3C25 2 20 2 16 5ZM16 5V16" fill="#f5ead0" stroke="#7b5a17"/>' + leaf(52, 11, 20, .5, '#6d9554') + rose(47, 9, .62))

# Invierno
save('muneco', 80, 112, '<path d="M14 66L0 52M4 56L2 48M66 66L80 52M76 56L78 48" stroke="#6a4526" stroke-width="3" stroke-linecap="round"/><circle cx="40" cy="82" r="29" fill="url(#n)"/><circle cx="40" cy="42" r="20" fill="url(#n)"/><path d="M22 56Q40 66 58 56L59 63Q40 73 21 63Z" fill="#b3303a"/><path d="M50 63L55 84 46 86 43 65Z" fill="#8f2530"/><path d="M25 10H55V28H25ZM18 26H62V31H18Z" fill="#25303c"/><path d="M25 21H55V26H25Z" fill="#b3303a"/><g fill="#1d2630"><circle cx="33" cy="39" r="2.400"/><circle cx="47" cy="39" r="2.400"/><circle cx="37" cy="80" r="2.400"/><circle cx="37" cy="92" r="2.400"/></g><path d="M39 43L56 47 39 49Z" fill="#ec8a35"/>',
     grad('n', [(0, '#ffffff'), (.6, '#e6f0f6'), (1, '#a3bccb')], 'radial', 'cx=".35" cy=".3" r=".8"'))
save('abeto', 76, 112, '<path d="M33 98H43V112H33Z" fill="#6a4526"/>' + ''.join(f'<path d="M38 {t}L{38 + w} {b}Q38 {b + 9} {38 - w} {b}Z" fill="{c}"/><path d="M38 {t}L{r1(38 + w * .62)} {r1(t + (b - t) * .62)}Q{38 + w * .3:.1f} {r1(t + (b - t) * .5)} 38 {r1(t + (b - t) * .66)}T{r1(38 - w * .62)} {r1(t + (b - t) * .62)}Z" fill="#f1f8fc"/>' for t, b, w, c in ((52, 98, 36, '#27515a'), (30, 72, 29, '#33656c'), (8, 46, 21, '#417a7e'))))
# Primavera
tul = lambda x, y, c, d, a: f'<path d="M38 74Q{r1((38 + x) / 2 + a)} {y + 26} {x} {y + 8}" stroke="#5d8f45" stroke-width="3" fill="none"/><path d="M{x - 9} {y - 9}L{x - 4} {y - 4} {x} {y - 13} {x + 4} {y - 4} {x + 9} {y - 9}C{x + 12} {y + 6} {x + 6} {y + 11} {x} {y + 11}S{x - 12} {y + 6} {x - 9} {y - 9}Z" fill="{c}"/><path d="M{x} {y - 13}C{x + 6} {y - 4} {x + 5} {y + 6} {x} {y + 11}-0 0" fill="{d}"/>'.replace('-0 0', 'Z')
save('tulipanes', 76, 112, leaf(38, 74, -118, 2, '#5d8f45') + leaf(38, 74, -62, 2, '#6fa352') + tul(16, 30, '#ef8fab', '#d96c8d', -4) + tul(60, 32, '#f3c64e', '#dba62c', 4) + tul(38, 18, '#e8556d', '#c43a54', 0) + '<path d="M22 66H54C50 78 60 84 58 98 57 108 50 112 38 112S19 108 18 98C16 84 26 78 22 66Z" fill="url(#v)"/><path d="M19 92Q38 100 57 92" stroke="#4f7fa8" stroke-width="3" fill="none"/>',
     grad('v', [(0, '#b9c8d4'), (.35, '#ffffff'), (1, '#9db1c0')]))
save('pajarera', 72, 112, '<path d="M32 82H40V112H32Z" fill="#7a5230"/><path d="M12 38H60V84H12Z" fill="url(#q)"/><path d="M12 50H60M12 62H60M12 74H60" stroke="#0002"/><path d="M4 42L36 10 68 42 62 47 36 21 10 47Z" fill="#c65f6f"/><circle cx="36" cy="54" r="9" fill="#2b2118"/><path d="M36 70V76" stroke="#7a5230" stroke-width="4" stroke-linecap="round"/><g transform="translate(48 74)"><path d="M-10 0C-10-8 0-12 7-6L12-4 7-2C6 6-2 9-8 5L-17 6Z" fill="#5f9cc9"/><path d="M-6 1C-2-3 3-1 3 3-1 5-4 4-6 1Z" fill="#3d76a3"/><circle cx="4" cy="-5" r="1.200"/><path d="M-3 6V11M0 6V11" stroke="#7a5230"/></g>' + flower(14, 40, .8, '#f7b6c8') + flower(58, 40, .8, '#fff3f4'),
     grad('q', [(0, '#d8c39a'), (.5, '#f5e8c8'), (1, '#c4ab7c')]))
# Verano
save('girasol', 76, 112, '<path d="M38 40V90" stroke="#4f8048" stroke-width="4"/>' + leaf(38, 76, -25, 1.3, '#4f8048') + leaf(38, 70, 205, 1.3, '#5f9450') + '<g transform="translate(38 34)">' + ''.join(f'<path d="M0-12C6-18 5-28 0-33-5-28-6-18 0-12Z" fill="{c}" transform="rotate({a})"/>' for off, c in ((0, '#e29a1c'), (11, '#f7c534')) for a in range(off, 360 + off, 23)) + '<circle r="14" fill="#5b3218"/><circle r="8" fill="#3d2010"/></g><path d="M20 84H56L51 112H25Z" fill="url(#z)"/><path d="M16 80H60V88H16Z" fill="#f4f7f8"/>',
     grad('z', [(0, '#2d7f98'), (.4, '#5fb8cd'), (1, '#1f6074')]))
save('faro', 64, 112, '<circle cx="32" cy="24" r="24" fill="url(#g)"/><path d="M22 34H42L48 104H16Z" fill="#f6f1e4"/><path d="M20.600 50H43.400L44.800 66H19.200ZM17.700 82H46.300L48 104H16Z" fill="#c93d3a"/><path d="M38 34H42L48 104H40Z" fill="#0002"/><path d="M18 30H46V35H18Z" fill="#2b3f4a"/><path d="M24 17H40V30H24Z" fill="#ffe9a0" stroke="#2b3f4a" stroke-width="2"/><path d="M21 18L32 7 43 18Z" fill="#c93d3a"/><path d="M28 104V95A4 4 0 0 1 36 95V104Z" fill="#2b3f4a"/><path d="M4 112C6 102 14 101 18 104 26 99 40 99 47 104 53 101 59 104 61 112Z" fill="#8b7a63"/>', GLOW)
save('caracola', 84, 74, '<path d="M4 74Q42 60 80 74Z" fill="#e3c78f"/><path d="M42 68C20 66 8 48 10 30L18 34 20 20 29 26 33 12 42 21 51 12 55 26 64 20 66 34 74 30C76 48 64 66 42 68Z" fill="url(#o)"/><path d="M42 66L18 34M42 66L29 26M42 66V21M42 66L55 26M42 66L66 34" stroke="#c8705c" stroke-width="1.800" fill="none"/><path d="M34 64H50L53 71H31Z" fill="#f0a58f"/>',
     grad('o', [(0, '#fff0e2'), (.6, '#f7bfa6'), (1, '#e58f78')], 'linear', 'x1="0" y1="0" x2="0" y2="1"'))
# Otoño
save('calabazas', 104, 92, pumpkin(40, 60, 1.35) + pumpkin(84, 76, .7) + oak(58, 88, -12, 1, '#d9a93c'))
mush = lambda x, y, s: f'<g transform="translate({x} {y}) scale({s})"><path d="M-8-30H8C6-16 9-8 11 0H-11C-9-8-6-16-8-30Z" fill="#f3e6cc"/><path d="M3-30H8C6-16 9-8 11 0H4Z" fill="#0002"/><path d="M-27-28C-25-58 25-58 27-28Q0-20-27-28Z" fill="#c13a26"/><g fill="#fff3e0"><circle cx="-13" cy="-37" r="4"/><circle cx="3" cy="-44" r="4.500"/><circle cx="15" cy="-34" r="3.500"/><circle cx="-2" cy="-31" r="2.500"/></g></g>'
save('setas', 88, 92, mush(34, 88, 1.3) + mush(68, 90, .75) + oak(4, 88, -8, .95, '#c4561c') + '<path d="M0 92Q44 82 88 92Z" fill="#5d7a35"/>')
save('buho', 72, 108, '<path d="M14 34L12 12 26 22H46L60 12 58 34C68 56 66 100 36 102 6 100 4 56 14 34Z" fill="url(#u)"/><path d="M36 48C52 48 54 96 36 97 18 96 20 48 36 48Z" fill="#e8cf9e"/><path d="M27 62l4 5 5-5 5 5 4-5M25 73l5 5 6-5 6 5 5-5M27 84l4 5 5-5 5 5 4-5" stroke="#9a6c38" stroke-width="2" fill="none"/><g fill="#fff6dc" stroke="#6b431f" stroke-width="2"><circle cx="25" cy="36" r="11"/><circle cx="47" cy="36" r="11"/></g><circle cx="26" cy="37" r="5"/><circle cx="46" cy="37" r="5"/><path d="M36 40L31 45 36 53 41 45Z" fill="#e79a2e"/><path d="M4 100H68V107H4Z" rx="3" fill="#6b431f"/><path d="M24 99v6M29 99v6M43 99v6M48 99v6" stroke="#e79a2e" stroke-width="3" stroke-linecap="round"/>',
     grad('u', [(0, '#7b4e25'), (.4, '#a8723a'), (1, '#5d3818')]))
# Halloween
save('calabaza-cara', 88, 84, '<circle cx="44" cy="50" r="42" fill="url(#g)"/>' + pumpkin(44, 53, 1.3, True), GLOW)
save('gato', 80, 108, '<path d="M58 98C82 98 80 66 70 62 66 60 63 66 67 69 72 74 70 88 54 88Z" fill="#17101d"/><path d="M16 14L26 25H42L52 14 53 38C54 48 48 52 46 54 62 64 64 90 60 106H12C8 88 10 64 22 54 18 50 14 46 15 38Z" fill="#17101d" stroke="#8d74a8" stroke-width="1.200"/><path d="M22 36Q27 29 32 36 27 41 22 36ZM36 36Q41 29 46 36 41 41 36 36Z" fill="#f5c33b"/><path d="M27 32.500V39M41 32.500V39" stroke="#17101d" stroke-width="2"/><path d="M32 42H36L34 45Z" fill="#d9849a"/><path d="M10 41L24 43M10 48L24 46M58 41L44 43M58 48L44 46" stroke="#cbb8dd" stroke-width=".9"/><path d="M24 57Q34 63 45 57" stroke="#e8702a" stroke-width="4" fill="none"/><circle cx="34" cy="63" r="4" fill="#f5c33b"/>')
save('pocion', 66, 104, '<circle cx="33" cy="68" r="33" fill="url(#y)"/><path d="M26 20H40V42C54 48 62 60 62 74 62 92 50 102 33 102S4 92 4 74C4 60 12 48 26 42Z" fill="#bfe6d033" stroke="#dff5e8" stroke-opacity=".7" stroke-width="2"/><path d="M7 68Q20 62 33 68T59 68C62 88 50 99 33 99S4 88 7 68Z" fill="#7ed957"/><g fill="#d9ffc4"><circle cx="22" cy="82" r="4"/><circle cx="40" cy="78" r="3"/><circle cx="34" cy="90" r="2.500"/><circle cx="36" cy="56" r="2.500"/></g><path d="M24 8H42V21H24Z" fill="#9a6c38"/><path d="M13 62C15 56 19 52 24 50" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linecap="round" fill="none"/>',
     grad('y', [(0, '#9df06b', .5), (1, '#9df06b', 0)], 'radial', ''))
# Carnaval
plume = lambda a, c, l: f'<g transform="translate(46 40) rotate({a})"><path d="M0 0C-11-{l // 2}-8-{l} 0-{l + 4} 8-{l} 11-{l // 2} 0 0Z" fill="{c}"/><path d="M0 0V-{l - 2}" stroke="#fff8"/></g>'
save('mascara', 92, 112, ''.join(plume(a, c, l) for a, c, l in ((-62, '#35a99a', 34), (62, '#35a99a', 34), (-36, '#e8455a', 36), (36, '#e8455a', 36), (-13, '#f2b731', 34), (13, '#7d5bd0', 34))) + '<path d="M43 66H49V104H43ZM28 104H64V112H28Z" fill="#8a6428"/><path d="M4 34C18 28 34 32 46 40 58 32 74 28 88 34 90 56 78 70 62 68 54 67 50 60 46 58 42 60 38 67 30 68 14 70 2 56 4 34Z" fill="url(#x)" stroke="#f6dc8c" stroke-width="2"/><path d="M15 47C22 40 33 42 37 51 31 57 19 57 15 47ZM77 47C70 40 59 42 55 51 61 57 73 57 77 47Z" fill="#1c0b1a" stroke="#f6dc8c" stroke-width="1.500"/><path d="M46 36L51 44 46 52 41 44Z" fill="#e8455a"/>',
     grad('x', [(0, '#5d3aa8'), (.5, '#a05fd6'), (1, '#4f2f94')]))
save('arlequin', 96, 104, '<path d="M24 78C18 50 4 48 8 24 22 26 34 34 40 50 40 28 46 14 58 6 66 24 62 38 60 50 68 36 80 32 90 36 90 56 76 60 74 78Z" fill="#7d5bd0"/><path d="M24 78C18 50 4 48 8 24 22 26 34 34 40 50L42 78Z" fill="#e8455a"/><path d="M60 50C68 36 80 32 90 36 90 56 76 60 74 78H58Z" fill="#35a99a"/><g fill="#f2b731" stroke="#8a6428"><circle cx="8" cy="24" r="6"/><circle cx="58" cy="7" r="6"/><circle cx="90" cy="37" r="6"/></g><path d="M18 78H80V90H18Z" fill="#f2b731"/>' + ''.join(f'<path d="M{x} 90H{x + 12.4:.1f}L{x + 6.2:.1f} 103Z" fill="{c}"/>' for x, c in ((18, '#e8455a'), (30.4, '#35a99a'), (42.8, '#7d5bd0'), (55.2, '#e8455a'), (67.6, '#35a99a'))))
# Día del Libro
save('rosa', 60, 112, '<path d="M30 28Q34 60 30 92" stroke="#3f7a3c" stroke-width="3" fill="none"/>' + leaf(32, 52, -28, 1.3, '#4f8f48') + leaf(32, 62, 205, 1.3, '#3f7a3c') + rose(30, 20, 1.9) + '<path d="M20 66H40C38 78 46 86 46 96 46 108 40 112 30 112S14 108 14 96C14 86 22 78 20 66Z" fill="#cfe9f055" stroke="#eaf7fb" stroke-opacity=".8" stroke-width="1.500"/><path d="M15 92Q30 87 45 92C47 105 41 110 30 110S13 105 15 92Z" fill="#9fd3e455"/>')
save('libro-abierto', 104, 78, '<path d="M4 22L52 32 100 22V68L52 78 4 68Z" fill="#8a2036"/><path d="M52 30C40 16 20 14 8 18V62C22 58 40 62 52 73 64 62 82 58 96 62V18C84 14 64 16 52 30Z" fill="#fbf2dc"/><path d="M52 30V73C48 62 44 60 40 58V22Q48 24 52 30Z" fill="#0001"/><path d="M15 27Q30 24 44 34M15 36Q30 33 44 43M15 45Q30 42 44 52M60 34Q74 24 89 27M60 43Q74 33 89 36M60 52Q74 42 89 45" stroke="#a08a63" stroke-width="1.600" fill="none"/>' + leaf(74, 20, 25, 1.1, '#4f8f48') + rose(70, 15, 1.3))

# Lo que cae por delante de la pared.
save('petalo', 40, 40, '<path d="M8 30C4 16 16 6 32 8 34 22 24 34 8 30Z" fill="#f7b6c8"/><path d="M10 28Q18 16 30 10" stroke="#fff8" stroke-width="2" fill="none"/>')
save('petalo-rojo', 40, 40, '<path d="M8 30C4 16 16 6 32 8 34 22 24 34 8 30Z" fill="#c92a42"/><path d="M10 28Q18 16 30 10" stroke="#ff9aa6" stroke-opacity=".6" stroke-width="2" fill="none"/>')
save('hoja', 40, 40, oak(6, 30, -42, 1.45, '#dd8a30'))
save('confeti', 40, 40, '<path d="M4 8L13 4 15 10 6 14Z" fill="#f2b731"/><circle cx="29" cy="11" r="4" fill="#e8455a"/><path d="M22 26L33 24 32 31 23 32Z" fill="#35a99a"/><circle cx="10" cy="29" r="3.500" fill="#a78bf0"/>')
save('murcielago', 44, 24, f'<g transform="translate(22 12)" fill="#120a16" stroke="#a98bc9" stroke-width=".8">{BAT}</g>')
save('luz', 40, 40, '<circle cx="20" cy="20" r="18" fill="url(#g)"/>', GLOW)
