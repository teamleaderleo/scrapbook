// Run on Node 22 with --experimental-strip-types. Relative budget avoids a
// machine-specific millisecond threshold. Measures grouping, not Vercel billing.
import assert from 'node:assert/strict';
import { timeBuckets } from '../components/machine-health/time-buckets.ts';

const hour = 3600000;
const start = Date.UTC(2026, 0, 1);
const options = { bins: 60, binMs: 12 * hour };
const rows = Array.from({ length: 2880 }, (_, i) =>
  new Date(start + (Math.floor(i / 2) - 720) * hour).toISOString()
);
const reference = () => Array.from({ length: options.bins }, (_, i) => {
  const from = start + i * options.binMs;
  return rows.filter(row => {
    const time = Date.parse(row);
    return time >= from && time < from + options.binMs;
  });
});
const current = () => timeBuckets(rows, row => row, start, options);
assert.deepEqual(current(), reference());

function cpu(fn) {
  const before = process.cpuUsage();
  const result = fn();
  const { user, system } = process.cpuUsage(before);
  assert.equal(result.length, options.bins);
  return user + system;
}
const oldTimes = [];
const newTimes = [];
for (let i = 0; i < 11; i++) {
  if (i % 2) oldTimes.push(cpu(reference));
  newTimes.push(cpu(current));
  if (!(i % 2)) oldTimes.push(cpu(reference));
}
const median = times => times.sort((a, b) => a - b)[5];
const before = median(oldTimes);
const after = median(newTimes);
console.log({ referenceMicroseconds: before, currentMicroseconds: after });
assert.ok(after < before / 2, 'Grouping must use less than half the CPU of repeated scans');
