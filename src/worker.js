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
      return data ? new Response(data) : new Response('Not found', { status: 404 });
    }
    return env.ASSETS.fetch(req);
  }
};
