// Preserve input order and the half-open [start, end) boundaries of each chart.
export function timeBuckets<T>(
  samples: readonly T[],
  timestamp: (sample: T) => string,
  start: number,
  { bins, binMs }: { bins: number; binMs: number }
) {
  const buckets = Array.from({ length: bins }, (): T[] => []);
  for (const sample of samples) {
    const index = Math.floor((Date.parse(timestamp(sample)) - start) / binMs);
    if (index >= 0 && index < bins) buckets[index].push(sample);
  }
  return buckets;
}
