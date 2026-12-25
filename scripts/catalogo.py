"""Convierte la respuesta de Wikidata (CC0) en src/catalogo.json.

curl -s https://query.wikidata.org/sparql -H 'accept: application/sparql-results+json' -H 'user-agent: app-libros' \
  --data-urlencode query@scripts/sagas.rq -o /tmp/sagas.json && python3 scripts/catalogo.py /tmp/sagas.json
Las sagas que faltan en Wikidata se escriben a mano en src/extras.json, con el mismo formato:
[clave, nombre en español, nombre original, autor, [[tomo, título en español, título original, portada (opcional)], …]]
Las correcciones a las de Wikidata van en src/ajustes.json: «nombre», «poner» (tomos) y «quitar» (números, también para no
aceptarlos de Open Library: libros sin publicar o que no son un tomo).
Los relatos y libros complementarios llevan un número intermedio, como 3.5.
"""
import datetime, json, re, sys

NOW = str(datetime.date.today().year + 1)
FIXED = json.load(open('src/ajustes.json', encoding='utf-8'))
series = {}
for row in json.load(open(sys.argv[1], encoding='utf-8'))['results']['bindings']:
    v = lambda k: row.get(k, {}).get('value', '').strip()
    s = series.setdefault(v('s').split('/')[-1], {'es': v('se'), 'any': v('sm'), 'en': v('sn'), 'vols': {}})
    if not re.fullmatch(r'\d{1,3}(\.\d+)?', v('n')) or v('y') >= NOW:
        continue
    es, en = v('be'), v('bn') or v('bm') or v('o')
    if es or en:
        s['vols'].setdefault(float(v('n')), []).append((es, en, v('au'), v('y')))

out = []
for key, s in series.items():
    # De cada tomo, la ficha más completa.
    vols = {n: max(b, key=lambda x: (bool(x[0]), bool(x[3]), bool(x[2]))) for n, b in s['vols'].items()}
    # Los últimos sin fecha ni título en español suelen ser libros sin publicar.
    if sum(bool(b[3]) for b in vols.values()) * 2 >= len(vols):
        while vols and not vols[max(vols)][3] and not vols[max(vols)][0]:
            del vols[max(vols)]
    if not 2 <= len(vols) <= 150 or not (s['es'] or any(b[0] for b in vols.values())):
        continue
    # Con muchos saltos en la numeración no es una saga completa: mejor lo que diga Open Library.
    if (int(max(vols)) - len({int(n) for n in vols if n >= 1 and n == int(n)})) * 3 > len(vols) and key not in FIXED:
        continue
    names = [b[2] for b in vols.values() if b[2]]
    author = max(names, key=names.count) if names else ''
    name = re.sub(r'\s*\([^)]*\)$', '', s['es'] or s['en'] or s['any'])
    if name and author:
        out.append([key, name, re.sub(r'\s*\([^)]*\)$', '', s['en'] or s['any']), author,
                    [[int(n) if n == int(n) else n, b[0], '' if b[1] == b[0] else b[1]] for n, b in sorted(vols.items())]])
out.sort(key=lambda s: int(s[0][1:]))
with open('src/catalogo.json', 'w', encoding='utf-8') as f:
    f.write('[\n' + ',\n'.join(json.dumps(s, ensure_ascii=False, separators=(',', ':')) for s in out) + '\n]\n')
print(len(out), 'sagas,', sum(len(s[4]) for s in out), 'tomos')
