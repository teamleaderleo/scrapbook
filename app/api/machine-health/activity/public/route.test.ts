import { expect, it, vi } from 'vitest';
import { activitySnapshot } from '@/tests/fixtures/machine-activity';
import { GET } from './route';

const read = vi.hoisted(() => vi.fn());
vi.mock('next/server', () => ({ connection: async () => {} }));
vi.mock('@/app/lib/machine-activity-store', () => ({ readMachineActivity: read }));

it('caches only explicit public fields even with unexpected store fields', async () => {
  const row = { ...activitySnapshot, extra: 'private' };
  read.mockResolvedValueOnce({ observedAt: row.checked_at, latest: [row], history: [row], privateAccess: false });
  const response = await GET();
  expect(read).toHaveBeenCalledWith(false);
  expect(response.headers.get('Vercel-CDN-Cache-Control')).toContain('s-maxage=10');
  const body = await response.json();
  for (const sample of [...body.latest, ...body.history]) {
    expect(sample.host).toBe(row.host);
    expect(sample).not.toHaveProperty('processes');
    expect(sample).not.toHaveProperty('extra');
  }
});

it('fails closed and never caches errors or private results', async () => {
  read.mockResolvedValueOnce({ privateAccess: true }).mockRejectedValueOnce(new Error('private'));
  for (let i = 0; i < 2; i++) {
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).not.toContain('private');
  }
});
