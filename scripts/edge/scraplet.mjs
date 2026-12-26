import postgres from 'postgres';

const url = Deno.env.get('SCRAPLET_DB_URL');
if (!url) throw new Error('Missing counter database configuration');
const sql = postgres(url, { prepare: false, max: 1, idle_timeout: 10, connect_timeout: 5 });
const origins = new Set(['https://teamleaderleo.com', 'https://www.teamleaderleo.com']);

Deno.serve(async request => {
  const origin = request.headers.get('origin');
  if (!origins.has(origin)) return new Response(null, { status: 403 });
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405, headers });
  try {
    const [row] = await sql`SELECT scrapbook_private.pets(${request.method === 'POST'}) AS pets`;
    const pets = Number(row.pets);
    if (!Number.isSafeInteger(pets) || pets < 0) throw new Error();
    return Response.json({ pets }, { headers });
  } catch {
    return Response.json({ error: 'Counter unavailable' }, { status: 503, headers });
  }
});
