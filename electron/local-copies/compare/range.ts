import {
  type LocalCompareCommit,
  type LocalCompareRequest,
  type LocalCompareResult,
  localComparePageSize,
} from '../../../src/shared/lib/local-copies/compare';
import { fields, git, gitBytes, LocalCopyError, line } from '../git';

export type ComparisonRange = Omit<LocalCompareResult, 'files'>;
export interface Reader {
  root: string;
  overrides: string[];
}

export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
}

async function readCommits(reader: Reader, from: string, to: string, page: number) {
  const { root, overrides } = reader;
  const range = `${from}..${to}`;
  const offset = (page - 1) * localComparePageSize;
  const [size, log] = await Promise.all([
    git(root, ['rev-list', '--count', range, '--'], { overrides }),
    git(
      root,
      [
        'log',
        '--no-show-signature',
        '--no-color',
        '--no-notes',
        '--no-decorate',
        '--no-use-mailmap',
        '--no-patch',
        '--no-ext-diff',
        '--no-textconv',
        '--encoding=UTF-8',
        '--topo-order',
        '--format=%H%x00%an%x00%aI%x00%s',
        '-z',
        `--skip=${offset}`,
        `--max-count=${localComparePageSize}`,
        range,
        '--',
      ],
      { overrides, maxBuffer: 2 * 1024 * 1024 },
    ),
  ]);
  const total = Number(line(size));
  const records = fields(log);
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    records.length !== 4 * Math.min(localComparePageSize, Math.max(0, total - offset))
  )
    throw new LocalCopyError('gitFailed');
  const commits: LocalCompareCommit[] = [];
  for (let i = 0; i < records.length; i += 4) {
    const sha = records[i];
    if (!isObjectId(sha)) throw new LocalCopyError('gitFailed');
    commits.push({ sha, author: records[i + 1], date: records[i + 2], subject: records[i + 3] });
  }
  return { total, commits };
}

async function mergeBase({ root, overrides }: Reader, from: string, to: string) {
  const bases = line(
    await git(root, ['merge-base', '--all', from, to], { overrides, allowMissing: true }),
  );
  if (!isObjectId(bases)) throw new LocalCopyError('comparisonBase');
  return bases;
}

async function firstParent({ root, overrides }: Reader, sha: string) {
  // A shallow boundary is not a root commit. Read the actual header rather
  // than the ancestry that a shallow revision walk pretends is available.
  const raw = await gitBytes(root, ['cat-file', 'commit', sha], { overrides });
  const end = raw.indexOf('\n\n');
  if (end < 0) throw new LocalCopyError('gitFailed');
  const parent = raw
    .subarray(0, end)
    .toString('latin1')
    .split('\n')
    .find((record) => record.startsWith('parent '));
  if (!parent) return null;
  const id = parent.slice('parent '.length);
  if (!isObjectId(id)) throw new LocalCopyError('gitFailed');
  return id;
}

export async function comparisonRange(
  reader: Reader,
  request: LocalCompareRequest,
  mode: 'list' | 'patch',
): Promise<ComparisonRange> {
  const local = request.expected.head;
  if (!local) throw new LocalCopyError('checkoutChanged');
  const other = request.target.sha;
  const [from, to] = request.reverse ? [other, local] : [local, other];
  const { commit } = request;
  // Opening a branch patch does not require another full history count.
  // Commit-specific patches still verify page membership on every read.
  const { commits, total } =
    mode === 'list' || commit !== undefined
      ? await readCommits(reader, from, to, request.page)
      : { commits: [], total: 0 };
  if (commit !== undefined && !commits.some(({ sha }) => sha === commit))
    throw new LocalCopyError('checkoutChanged');
  const base = commit
    ? await firstParent(reader, commit)
    : request.straight
      ? from
      : await mergeBase(reader, from, to);
  return { from, to, base, head: commit ?? to, commits, total };
}
