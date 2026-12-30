import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FilesPageVM } from '../../vm';
import type { RemoteRepository } from '../repository';
import { type Attribution, attributions } from './query';
import {
  type BlameSource,
  displayedSource,
  type LineRange,
  previousSource,
} from './source';

export interface BlamePage {
  source: BlameSource;
  range: LineRange;
  start: number;
  end: number;
  ignore: boolean;
  canIgnore: boolean;
  rest: boolean;
  groups: Attribution[];
  previous?: BlamePage;
}
export type BlameAction =
  | { type: 'initial' }
  | { type: 'earlier'; group: Attribution }
  | { type: 'back' }
  | { type: 'ignore' }
  | { type: 'scope' }
  | { type: 'page'; line: number; jump?: boolean };

const pageSize = 100; // GitLab's default GraphQL range limit.
export function pageRange(range: LineRange, line: number) {
  const anchor = Math.min(range.end, Math.max(range.start, line));
  const start =
    range.start + Math.floor((anchor - range.start) / pageSize) * pageSize;
  return { start, end: Math.min(start + pageSize - 1, range.end) };
}

async function sourceFor(
  api: RemoteRepository,
  files: FilesPageVM,
  action: BlameAction,
  current?: BlamePage,
) {
  if (action.type === 'initial') return displayedSource(api, files);
  if (!current) throw new LocalizedError('blame.unavailable');
  if (action.type === 'earlier') {
    const { group } = action;
    if (!current.groups.includes(group) || !group.previous)
      throw new LocalizedError('blame.unavailable');
    return previousSource(api, group.previous);
  }
  return current.source;
}
export async function blamePage(
  api: RemoteRepository,
  files: FilesPageVM,
  action: BlameAction,
  current?: BlamePage,
): Promise<BlamePage> {
  if (action.type === 'back' && current?.previous) return current.previous;
  const source = await sourceFor(api, files, action, current);
  api.signal.throwIfAborted();
  const previous = action.type === 'earlier' ? current : current?.previous;
  const ignore =
    action.type === 'ignore' ? !current?.ignore : !!current?.ignore;
  const selected =
    action.type === 'scope'
      ? current?.range !== source.selection
      : !current || current.range === source.selection;
  const range =
    selected && source.selection
      ? source.selection
      : { start: 1, end: source.lines.length };
  const line =
    action.type === 'page'
      ? action.line
      : action.type === 'earlier'
        ? action.group.first
        : (current?.start ?? range.start);
  if (!source.lines.length)
    return {
      source,
      range,
      start: 0,
      end: 0,
      previous,
      ignore,
      rest: false,
      groups: [],
      canIgnore: false,
    };
  const page = pageRange(range, line);
  const result = await attributions(api, source, {
    ...page,
    project: files.projectPath,
    ignore,
    canIgnore: current?.canIgnore,
    rest: current?.rest,
  });
  return { source, range, previous, ignore, ...page, ...result };
}

export function blameAge(date?: string) {
  if (!date) return;
  const days = (Date.now() - Date.parse(date)) / 86400000;
  if (!Number.isFinite(days)) return;
  if (days < 7) return 4;
  if (days < 30) return 3;
  if (days < 90) return 2;
  if (days < 365) return 1;
  return 0;
}
