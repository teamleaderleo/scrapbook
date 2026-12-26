import { beforeEach, expect, it, vi } from 'vitest';
const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('./db/db', () => ({
  client: Object.assign(db.query, { json: (v: unknown) => v }),
}));
import { activitySnapshot } from '@/tests/fixtures/machine-activity';
import {
  readMachineActivity,
  saveMachineActivity,
} from './machine-activity-store';
beforeEach(() => {
  db.query.mockReset();
});
it('never returns process identity in public responses or historical rows', async () => {
  db.query.mockResolvedValue([
    { payload: { ...activitySnapshot, checked_at: new Date().toISOString() } },
  ]);
  const data = await readMachineActivity(false);
  expect(JSON.stringify(data)).not.toContain('PRIVATE-PROCESS');
  const privateData = await readMachineActivity(true);
  expect(privateData.latest[0].processes?.[0].name).toBe('PRIVATE-PROCESS');
  expect(privateData.history[0]).not.toHaveProperty('processes');
});
it('expires private detail on read even if both collectors have stopped', async () => {
  db.query.mockResolvedValue([
    {
      payload: {
        ...activitySnapshot,
        checked_at: new Date(Date.now() - 16 * 60000).toISOString(),
      },
    },
  ]);
  expect(JSON.stringify(await readMachineActivity(true))).not.toContain(
    'PRIVATE-PROCESS'
  );
});
it('guards both upserts against stale arrivals and stores only aggregates in history', async () => {
  db.query.mockResolvedValue([{ idle: true }]);
  const earlier = {
    ...activitySnapshot,
    checked_at: '2026-09-05T02:59:00Z',
    processes: null,
  };
  expect(await saveMachineActivity(activitySnapshot, earlier)).toBe(true);
  expect(db.query).toHaveBeenCalledTimes(1);
  const [strings, ...bindings] = db.query.mock.calls[0];
  const sql = strings.join('?');
  expect(sql).toContain(
    'WHERE machine_activity_status.checked_at <= EXCLUDED.checked_at'
  );
  expect(sql).toContain(
    'WHERE machine_activity_samples.checked_at <= EXCLUDED.checked_at'
  );
  expect(sql).toContain("interval '15 minutes'");
  expect(sql).toContain("interval '2 hours'");
  const samples = bindings.find(Array.isArray);
  expect(samples).toHaveLength(2);
  expect(JSON.stringify(samples)).not.toContain('PRIVATE-PROCESS');
  expect(JSON.stringify(bindings)).toContain('PRIVATE-PROCESS');
});
