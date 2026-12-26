import { POST as activity } from '../../app/api/machine-health/activity/ingest/route';
import { POST as health } from '../../app/api/machine-health/ingest/route';
import { POST as codex } from '../../app/api/machine-health/codex-usage/ingest/route';
import { POST as agents } from '../../app/api/machine-health/agent-usage/ingest/route';
import { POST as proxy } from '../../app/api/proxy-health/ingest/route';

const handlers = new Map([
  ['/machine-health/activity/ingest', activity],
  ['/machine-health/ingest', health],
  ['/machine-health/codex-usage/ingest', codex],
  ['/machine-health/agent-usage/ingest', agents],
  ['/proxy-health/ingest', proxy],
]);

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const path = new URL(request.url).pathname.replace(/^\/(?:functions\/v1\/)?scrapbook-ingest\//, '/');
  const handler = handlers.get(path);
  if (!handler) return new Response(null, { status: 404 });
  try {
    return await handler(request);
  } catch {
    return Response.json({ error: 'Report unavailable' }, { status: 503 });
  }
});
