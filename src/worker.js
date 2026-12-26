const OPEN = Date.parse('2027-01-01T00:00:00+01:00');
const pipe = async (b, T) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new T('deflate-raw'))).arrayBuffer());
async function lock(hex) {
  const bytes = Uint8Array.from(hex.match(/../g), v => parseInt(v, 16));
  const d = JSON.parse(new TextDecoder().decode(await pipe(bytes, DecompressionStream)));
  d[2] = '';
  const out = await pipe(new TextEncoder().encode(JSON.stringify(d)), CompressionStream);
  return Array.from(out, b => b.toString(16).padStart(2, '0')).join('');
}

const rand = n => crypto.randomUUID().replace(/-/g, '').slice(0, n);
const valid = d => d.length <= 20000 && /^[0-9a-f]+$/.test(d);
async function boxes(req, env, path) {
  if (req.method === 'POST' && path === '/api/boxes') {
    const name = (await req.text()).trim().slice(0, 30);
    if (!name) return new Response('Name needed', { status: 400 });
    const id = rand(10), key = rand(24);
    await env.LETTERS.put('box:' + id, JSON.stringify({ name, key }));
    return Response.json({ id, key });
  }
  const m = path.match(/^\/api\/boxes\/([0-9a-f]{10})(?:\/(letters|inbox)(?:\/([0-9a-f]{12}))?)?$/);
  const box = m && await env.LETTERS.get('box:' + m[1], 'json');
  if (!box) return new Response('Not found', { status: 404 });
  const [, id, what, lid] = m, prefix = 'l:' + id + ':';
  if (!what) return Response.json({ name: box.name });
  if (what === 'letters' && req.method === 'POST') {
    const data = await req.text();
    if (!valid(data)) return new Response('Bad letter', { status: 400 });
    await env.LETTERS.put(prefix + rand(12), data);
    return new Response('ok');
  }
  if (req.headers.get('x-key') !== box.key) return new Response('No', { status: 403 });
  if (lid && req.method === 'DELETE') {
    await env.LETTERS.delete(prefix + lid);
    return new Response('ok');
  }
  const { keys } = await env.LETTERS.list({ prefix, limit: 200 });
  const locked = Date.now() < OPEN;
  const letters = locked ? [] : await Promise.all(keys.map(async k => ({ id: k.name.slice(prefix.length), data: await env.LETTERS.get(k.name) })));
  return Response.json({ name: box.name, count: keys.length, locked, letters }, { headers: { 'cache-control': 'no-store' } });
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname.startsWith('/api/boxes')) return boxes(req, env, pathname);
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
