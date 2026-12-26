const OPEN = Date.parse('2027-01-01T00:00:00+01:00');
const pipe = async (b, T) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new T('deflate-raw'))).arrayBuffer());
async function lock(hex) {
  const bytes = Uint8Array.from(hex.match(/../g), v => parseInt(v, 16));
  const d = JSON.parse(new TextDecoder().decode(await pipe(bytes, DecompressionStream)));
  d[2] = '';
  const out = await pipe(new TextEncoder().encode(JSON.stringify(d)), CompressionStream);
  return Array.from(out, b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (req.method === 'POST' && pathname === '/api/letters') {
      const data = await req.text();
      if (data.length > 20000 || !/^[0-9a-f]+$/.test(data)) return new Response('Bad letter', { status: 400 });
      const id = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
      await env.LETTERS.put(id, data);
      return Response.json({ id });
    }
    const m = pathname.match(/^\/api\/letters\/([0-9a-f]{10})$/);
    if (m) {
      const data = await env.LETTERS.get(m[1]);
      if (!data) return new Response('Not found', { status: 404 });
      const now = Date.now();
      return new Response(now < OPEN ? await lock(data) : data, { headers: { 'x-now': String(now), 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(req);
  }
};
