// Run in a disposable local Deno process with --allow-env and no network permission.
// Invalid requests must terminate before a database connection is attempted.
import assert from 'node:assert/strict';

for (const key of ['SCRAPBOOK_INGEST_DB_URL', 'SCRAPLET_DB_URL']) {
  Deno.env.set(key, 'postgresql://fixture@127.0.0.1:1/fixture');
}
Deno.env.set('MACHINE_HEALTH_INGEST_SECRET', 'machine-fixture');
Deno.env.set('PROXY_HEALTH_INGEST_SECRET', 'proxy-fixture');

let handler;
Deno.serve = callback => { handler = callback; };
await import('../../build/supabase/functions/scrapbook-ingest/index.js');
const base = 'https://example.test/functions/v1/scrapbook-ingest/';
const send = (path, token, body = 'null') => handler(new Request(base + path + '/ingest', {
  method: 'POST', headers: { authorization: 'Bearer ' + token }, body,
}));
for (const path of ['machine-health/activity', 'machine-health', 'machine-health/codex-usage',
  'machine-health/agent-usage', 'proxy-health']) {
  const proxy = path === 'proxy-health';
  assert.equal((await send(path, 'local-test')).status, 401);
  assert.equal((await send(path, proxy ? 'machine-fixture' : 'proxy-fixture')).status, 401);
  assert.equal((await send(path, proxy ? 'proxy-fixture' : 'machine-fixture')).status, 400);
}
assert.equal((await send('machine-health/activity', 'machine-fixture', 'x'.repeat(32769))).status, 413);
assert.equal((await send('unknown', 'machine-fixture')).status, 404);

await import('../../build/supabase/functions/scraplet/index.js');
const pet = (method, origin) => handler(new Request('https://example.test/scraplet', {
  method, headers: { origin },
}));
assert.equal((await pet('POST', 'https://example.test')).status, 403);
assert.equal((await pet('OPTIONS', 'https://www.teamleaderleo.com')).status, 204);
assert.equal((await pet('DELETE', 'https://teamleaderleo.com')).status, 405);
console.log('Edge request checks passed');
