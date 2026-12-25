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


def garland(name, pine):
    random.seed(7)
    w, h = 260, 74
    y = lambda x: 12 + 32 * math.sin(math.pi * ((x % w) / w))
    body = []
    if pine:
        for shade, n, size in (('#1d4227', 150, 17), ('#2f5f36', 190, 15), ('#54824a', 110, 12)):
            d = ''
            for _ in range(n):
                x, a, l = random.uniform(-14, w + 14), random.uniform(0, math.tau), random.uniform(size * .6, size)
                d += f'M{r1(x)} {r1(y(x) + random.uniform(-4, 5))}l{r1(math.cos(a) * l)} {r1(math.sin(a) * l * .85)}'
            body.append(f'<path d="{d}" stroke="{shade}" stroke-width="1.7" stroke-linecap="round" fill="none"/>')
    else:
        body.append('<path d="' + 'M' + 'L'.join(f'{x} {r1(y(x))}' for x in range(0, w + 1, 10)) + '" stroke="#4d3b22" stroke-width="2" fill="none"/>')
        for i in range(46):
            x = i * w / 46
            c = random.choice(['#3c6b3b', '#4f8048', '#2c5531', '#6d9554'])
            a, s = (random.uniform(20, 160) if i % 3 else random.uniform(200, 340)), random.uniform(.65, 1.05)
            body.append(tiled(w, lambda q: leaf(q, y(q), a, s, c), [x]))
    if pine:
        for x in (34, 92, 151, 214):
            for dx, dy in ((0, 0), (6, 3), (1, 7)):
                body.append(f'<circle cx="{x + dx}" cy="{r1(y(x) + dy + 2)}" r="3.6" fill="#a3182b"/><circle cx="{x + dx - 1}" cy="{r1(y(x) + dy + 1)}" r="1" fill="#ff9c96"/>')
        bow = lambda x: f'<g transform="translate({x} 12)" fill="#c79a35" stroke="#7b5a17" stroke-width=".7"><path d="M0 2C-6 14-12 24-9 34L-3 29 0 6 3 29 9 34C12 24 6 14 0 2Z"/><path d="M0 0C-8-11-22-10-20 0-19 9-7 8 0 0 8-11 22-10 20 0 19 9 7 8 0 0Z" fill="#e3bd55"/><circle r="4" fill="#c79a35"/></g>'
        body.append(bow(0) + bow(w))
    for x in range(13, w, 26):
        body.append(f'<circle cx="{x}" cy="{r1(y(x) + 7 + (x % 3) * 3)}" r="11" fill="url(#g)"/>')
    save(name, w, h, ''.join(body), GLOW)


garland('guirnalda-navidad', True)
garland('guirnalda-hiedra', False)

# Cenefa del canto de la balda.
for name, holly in (('canto-navidad', True), ('canto-hiedra', False)):
    b = ''
    if holly:
        for x, a in ((21, 200), (43, -20)):
            b += f'<g transform="translate({x} 9) rotate({a})"><path d="M0 0C2-2 3-5 5-4 6-6 9-6 10-4 13-5 15-3 18 0 15 3 13 5 10 4 9 6 6 6 5 4 3 5 2 2 0 0Z" fill="#c9a548"/><path d="M1 0H16" stroke="#5e4812"/></g>'
        b += ''.join(f'<circle cx="{x}" cy="{y}" r="2.7" fill="#b3202f"/><circle cx="{x - .8}" cy="{y - .8}" r=".8" fill="#ffaea6"/>' for x, y in ((29.5, 10.5), (34.5, 10.5), (32, 6.5)))
    else:
        b += '<path d="M0 9Q16 2 32 9T64 9" stroke="#b08d3a" stroke-width="1.3" fill="none"/>' + ''.join(leaf(x, y, a, .62, '#c9a548', '#5e4812') for x, y, a in ((8, 6, -60), (20, 6, 30), (40, 12, 60), (53, 12, -30)))
    save(name, 64, 18, b)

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
