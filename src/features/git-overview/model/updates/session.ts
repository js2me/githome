import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';
import type { GitFilter, SortOrder } from '../list';
import { type CopyRow, sameEntry, trackingRemote } from '../overview';

export interface OverviewPosition {
  table: number;
  content: number;
  dialog: number;
  page: number;
  trigger: 'branches' | 'details';
  files?: { id: string; inspector: boolean };
}

export interface OverviewView {
  filter: string;
  category: GitFilter;
  order: SortOrder | null;
  selected: string[];
  inspectedId: string | null;
  section: 'commits' | 'branches';
  branchFilter: string;
  position: OverviewPosition;
}

type Verification = Pick<
  CopyRow,
  'fetched' | 'sourceProjectId' | 'defaultBranch' | 'projectDefaultBranch'
> & {
  identity: string;
};

function identity({ entry, snapshot, error }: CopyRow) {
  const checkout = snapshot?.checkout;
  const sha = snapshot?.upstream?.sha;
  if (
    error ||
    !sha ||
    !checkout?.head ||
    !checkout.branch ||
    !trackingRemote(checkout) ||
    !sameEntry(checkout.entry, entry)
  )
    return;
  return JSON.stringify([checkout, sha]);
}

// Keep only the navigation state and the identity of checked refs. Branch lists,
// commit messages and file status must always come from a fresh disk scan.
export class OverviewSession {
  view?: OverviewView;
  private readonly checked = new Map<string, Verification>();

  remember(view: OverviewView, rows: CopyRow[]) {
    this.view = view;
    this.checked.clear();
    this.record(rows);
  }

  record(rows: CopyRow[]) {
    for (const row of rows) {
      const {
        entry,
        fetched,
        sourceProjectId,
        defaultBranch,
        projectDefaultBranch,
      } = row;
      const key = fetched && identity(row);
      if (key)
        this.checked.set(entry.id, {
          identity: key,
          fetched,
          sourceProjectId,
          defaultBranch,
          projectDefaultBranch,
        });
      else this.checked.delete(entry.id);
    }
  }

  restore(row: CopyRow): CopyRow {
    const previous = this.checked.get(row.entry.id);
    if (!previous || identity(row) !== previous.identity) return row;
    const { fetched, sourceProjectId, defaultBranch, projectDefaultBranch } =
      previous;
    return {
      ...row,
      fetched,
      sourceProjectId,
      defaultBranch,
      projectDefaultBranch,
    };
  }
}

const sessions = new WeakMap<SettingsStore, Map<string, OverviewSession>>();
const scope = (account: GitLabConnection) =>
  JSON.stringify(gitlabConnectionKey(account));

export function overviewSession(settings: SettingsStore) {
  const account = settings.activeConnection;
  if (!account) return;
  const accounts = sessions.get(settings) ?? new Map<string, OverviewSession>();
  const valid = new Set(settings.connections.map(scope));
  for (const key of accounts.keys()) if (!valid.has(key)) accounts.delete(key);
  const key = scope(account);
  const session = accounts.get(key) ?? new OverviewSession();
  accounts.set(key, session);
  sessions.set(settings, accounts);
  return session;
}
