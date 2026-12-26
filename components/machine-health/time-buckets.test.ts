import { expect, it, vi } from 'vitest';
import { timeBuckets } from './time-buckets';

it('assigns unsorted samples once, retaining duplicates, gaps and half-open boundaries', () => {
  const start = Date.parse('2026-12-26T00:00:00Z');
  const samples = [3000, 0, 2999, 2000, -1, 2000, 4000, 999, NaN];
  const stamp = vi.fn((offset: number) =>
    Number.isNaN(offset) ? 'invalid' : new Date(start + offset).toISOString()
  );
  expect(timeBuckets(samples, stamp, start, { bins: 4, binMs: 1000 })).toEqual([
    [0, 999], [], [2999, 2000, 2000], [3000],
  ]);
  expect(stamp).toHaveBeenCalledTimes(samples.length);
});
