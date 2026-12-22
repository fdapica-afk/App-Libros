// Las portadas externas se sirven desde aquí: Open Library redirige a servidores de archive.org
// que cambian, y así el navegador (y sus bloqueadores) solo ven esta misma web.
const REMOTE = /^https:\/\/(books\.google\.com\/books\/|covers\.openlibrary\.org\/b\/id\/\d+-[SML]\.jpg$)/;
const TYPES = /^image\/(jpeg|png|gif|webp)\b/;

export async function remoteCover(url, get = fetch) {
  if (!REMOTE.test(url)) return null;
  const u = new URL(url);
  if (u.hostname === 'covers.openlibrary.org') u.searchParams.set('default', 'false');
  const r = await get(u.href, { headers: { 'user-agent': 'app-libros' }, signal: AbortSignal.timeout(10000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 2592000, '400-599': 0 } } });
  const type = r.headers.get('content-type') || '';
  if (!r.ok || !TYPES.test(type)) {
    console.warn(`portada: ${u.hostname} ${r.status} ${type}`);
    await r.body?.cancel();
    return null;
  }
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=2592000', 'x-content-type-options': 'nosniff' } });
}
