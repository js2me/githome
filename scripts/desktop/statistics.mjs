// Median and nearest-rank p95. Do not change the order of the raw samples.
export function statistics(values) {
  if (!values.length || !values.every(Number.isFinite))
    throw Error('Missing measurements');
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return {
    p50: (sorted[middle] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}
