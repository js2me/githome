import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { statistics } from './statistics.mjs';

function archiveSizes(files) {
  const bytes = Number(
    execFileSync('du', ['-sbLc', ...files], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .at(-1)
      .split('\t')[0],
  );
  const compressed = Number(
    execFileSync(
      'bash',
      // Count the files a standalone archive needs, including symlink targets.
      ['-o', 'pipefail', '-c', 'tar -chzf - -- "$@" | wc -c', 'tar', ...files],
      { encoding: 'utf8' },
    ),
  );
  return { unpackedMiB: bytes / 2 ** 20, tarGzMiB: compressed / 2 ** 20 };
}

export function summarizeRuns(rows) {
  const summary = {};
  for (const { shell, scenario } of rows) {
    const key = `${shell}-${scenario}`;
    if (summary[key]) continue;
    const group = rows.filter(
      (r) => r.shell === shell && r.scenario === scenario && r.round > 0,
    );
    if (!group.length) continue;
    const metrics = Object.keys(group[0].metrics).filter(
      (name) => !['width', 'height', 'scrollY', 'jumpMs'].includes(name),
    );
    summary[key] = {
      runs: group.length,
      ...Object.fromEntries(
        metrics.map((name) => [
          name,
          statistics(group.map((r) => r.metrics[name])),
        ]),
      ),
    };
    if (scenario === '5000') {
      if (!('mountedMs' in group[0].metrics)) {
        // Earlier probes checked DOM presence only.
        summary[key].mountedMs = statistics(group.map((r) => r.metrics.jumpMs));
        continue;
      }
      const visible = group
        .map((r) => r.metrics.jumpMs)
        .filter(Number.isFinite);
      summary[key].visibleJumps = visible.length;
      summary[key].jumpMs = visible.length ? statistics(visible) : null;
    }
  }
  return summary;
}

export function report(directory) {
  const rows = readFileSync(resolve(directory, 'runs.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  const summary = summarizeRuns(rows);
  const sizes = {
    wails: archiveSizes(['release/wails/githome']),
    electron: archiveSizes([
      process.env.ELECTRON_OVERRIDE_DIST_PATH || 'node_modules/electron/dist',
      'experiments/wails/dist',
      'scripts/desktop/electron.cjs',
    ]),
  };
  const json = JSON.stringify({ summary, sizes }, null, 2);
  writeFileSync(resolve(directory, 'summary.json'), `${json}\n`);
  console.log(json);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  report(process.argv[2]);
