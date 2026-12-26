import { unstable_doesMiddlewareMatch } from 'next/dist/experimental/testing/server/middleware-testing-utils';
import { expect, it } from 'vitest';
import { config } from './proxy';

const matches = (url: string) =>
  unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

it.each([
  '/',
  '/desk',
  '/desk/godlier-than-god',
  '/feed.xml',
  '/api/bot-desk?slug=foo',
  '/robots.txt',
  '/api/machine-health/activity/public',
  '/api/machine-health/activity/ingest',
  '/api/machine-health/ingest',
  '/api/machine-health/agent-usage/ingest',
  '/api/machine-health/codex-usage/ingest',
  '/api/proxy-health/ingest',
  '/proxy-dashboard',
  '/_next/static/chunk.js',
])('keeps %s off the session refresh path', url =>
  expect(matches(url)).toBe(false)
);

it.each([
  '/?code=abc',
  '/auth/callback?code=abc',
])('always handles callbacks for %s', url => expect(matches(url)).toBe(true));

it.each([
  '/space',
  '/space/read/foo',
  '/machine-health',
  '/machine-health/access/oauth/github',
  '/api/machine-health/activity',
  '/api/machine-health/agent-usage/summary',
])('refreshes sessions only when a Supabase cookie can be present on %s', url => {
  expect(matches(url)).toBe(false);
  for (const name of ['sb-project-auth-token', 'sb-project-auth-token.0']) {
    expect(unstable_doesMiddlewareMatch({
      config, nextConfig: {}, url, cookies: { theme: 'light', [name]: 'value' },
    })).toBe(true);
  }
});
