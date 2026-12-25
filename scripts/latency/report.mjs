import { statistics } from '../desktop/statistics.mjs';

function typing(rows) {
  // Event Timing censors durations below 16 ms. Keep those keys in the denominator.
  const values = rows.flatMap(({ keys, durations }) => [
    ...Array(keys - durations.length).fill(0),
    ...durations,
  ]);
  const stats = statistics(values);
  // If a middle rank is censored, the exact median is unknown.
  const censored = values.filter((value) => value === 0).length;
  return {
    keys: values.length,
    over50: values.filter((value) => value > 50).length,
    p50:
      censored > values.length / 2
        ? '<16'
        : censored === values.length / 2
          ? null
          : stats.p50,
    p95: stats.p95 || '<16',
    ...(rows[0].frameMs && {
      toFrameMs: statistics(rows.flatMap((r) => r.frameMs)),
    }),
  };
}

export function summarize(rows) {
  const common = { runs: rows.length };
  if (rows[0].control) common.control = typing(rows.map((row) => row.control));
  if (rows[0].fields) {
    const fields = Object.keys(rows[0].fields).map((key) => [
      key,
      typing(rows.map((row) => row.fields[key])),
    ]);
    return { ...common, fields: Object.fromEntries(fields) };
  }
  const metric = (select) => statistics(rows.map(select));
  const scroll = {
    frameMsP95: metric((row) => row.scroll.frameMsP95),
    layoutMs: metric((row) => row.scroll.layoutMs),
    scriptMs: metric((row) => row.scroll.scriptMs),
    blankFrames: rows.reduce((count, row) => count + row.scroll.blankFrames, 0),
  };
  if (rows.every((row) => Number.isInteger(row.scroll.framesOver25Ms)))
    scroll.framesOver25Ms = rows.reduce(
      (count, row) => count + row.scroll.framesOver25Ms,
      0,
    );
  if (rows[0].stress) return { ...common, stress: true, ...scroll };
  const jumps = {};
  for (const pct of Object.keys(rows[0].jumps)) {
    jumps[pct] = {};
    for (const name of ['codeMs', 'colorMs', 'hiddenChunks']) {
      jumps[pct][name] = metric((row) => row.jumps[pct][name]);
    }
  }
  return {
    ...common,
    chatBefore: typing(rows.map((row) => row.first)),
    chatAfter: typing(rows.map((row) => row.last)),
    codeMs: metric((row) => row.initial.codeMs),
    firstColorLagMs: metric((row) => row.initial.firstColorLagMs),
    jumps,
    ...scroll,
  };
}
