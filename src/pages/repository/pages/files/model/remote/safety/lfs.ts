import { matchesRefPattern } from '@/shared/lib/gitlab/ref-pattern';
import type { Snapshot } from '../repository';

export interface LfsPointer {
  oid: string;
  size: number;
  extensions?: boolean;
}

// Git LFS v1 pointers are small ASCII documents, even for a binary object.
export function lfsPointer(text?: string | null): LfsPointer | undefined {
  if (!text || text.length > 1024) return;
  const lines = text.trimEnd().split(/\r?\n/);
  if (
    !/^version https:\/\/(?:git-lfs\.github\.com|hawser\.github\.com)\/spec\/v1$/.test(
      lines[0],
    )
  )
    return;
  const oid = /^oid sha256:([a-f\d]{64})$/i.exec(lines.at(-2) ?? '')?.[1];
  const size = /^size (\d+)$/.exec(lines.at(-1) ?? '')?.[1];
  if (!oid || !size || !Number.isSafeInteger(Number(size))) return;
  if (lines.slice(1, -2).some((line) => !/^ext-\d+-\S+ .+$/.test(line))) return;
  return {
    oid: oid.toLowerCase(),
    size: Number(size),
    ...(lines.length > 3 && { extensions: true }),
  };
}

export function snapshotPointer(snapshot?: Snapshot) {
  if (!snapshot?.content || snapshot.content.length > 1500) return;
  try {
    return lfsPointer(atob(snapshot.content));
  } catch {
    return;
  }
}

// Support the usual rules written by git lfs track. If another pattern might
// override the filter, use local Git instead of guessing at Git's attributes.
function applies(pattern: string, path: string) {
  if (!pattern.includes('/'))
    return matchesRefPattern(path.split('/').at(-1)!, pattern);
  const parts = pattern.replace(/^\//, '').split('/');
  const names = path.split('/');
  return (
    parts.length === names.length &&
    parts.every((part, i) => matchesRefPattern(names[i], part))
  );
}

function rule(line: string) {
  const [pattern, ...values] = line.split(/\s+/);
  if (
    !values.length ||
    pattern.startsWith('!') ||
    /[?[\]"\\]/.test(pattern) ||
    pattern.includes('**') ||
    values.some((value) => !/^[-!]?[\w.][\w.-]*(?:=\S+)?$/.test(value))
  )
    return;
  return {
    pattern,
    filter: values.findLast((value) => /^[-!]?filter(?:=|$)/.test(value)),
    lock: values.findLast((value) => /^[-!]?lockable(?:=|$)/.test(value)),
  };
}

function trackedRules(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

export function lockablePath(path: string, attributes: string[]) {
  let lockable = false;
  for (const [depth, text] of attributes.entries()) {
    const relative = path.split('/').slice(depth).join('/');
    for (const line of trackedRules(text)) {
      const parsed = rule(line);
      if (!parsed) return;
      if (parsed.lock && applies(parsed.pattern, relative))
        lockable = parsed.lock === 'lockable';
    }
  }
  return lockable;
}

export function lfsTracked(path: string, attributes: string[]) {
  // GitLab's AttributesAtRefParser uses only the root file and selects
  // the last matching line as a whole. Git merges individual attributes
  // and also visits each parent directory. Require both to agree.
  if (!path || path.split('/').some((part) => !part || part.startsWith('.')))
    return false;
  let enabled = false;
  let gitlab = false;
  const patterns = new Set<string>();
  for (const [depth, text] of attributes.entries()) {
    const relative = path.split('/').slice(depth).join('/');
    for (const line of trackedRules(text)) {
      const parsed = rule(line);
      if (!parsed) return false;
      const { pattern, filter } = parsed;
      if (depth === 0) {
        if (patterns.has(pattern)) return false;
        patterns.add(pattern);
        const glob = pattern.startsWith('/') ? pattern : `*/${pattern}`;
        if (matchesRefPattern(`/${relative}`, glob))
          gitlab = filter === 'filter=lfs';
      }
      if (filter && applies(pattern, relative))
        enabled = filter === 'filter=lfs';
    }
  }
  return gitlab && enabled;
}
