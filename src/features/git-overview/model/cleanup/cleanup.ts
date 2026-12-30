import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import type { GitOperation } from '@/shared/lib/local-copies/sync';
import { type CopyRow, processCopies } from '../overview';
import { sameScope, verifiedCheckout } from '../updates/batch';
import {
  branchTotal,
  type Candidate,
  filterBranches,
  type Group,
  syncedDefault,
} from './plan';

type Phase = 'select' | 'confirm' | 'running' | 'report';
type Remove = (
  row: CopyRow,
  operation: Extract<GitOperation, { kind: 'delete' | 'switch' | 'create' }>,
) => Promise<CopyRow>;

export class BranchCleanup {
  @observable accessor phase: Phase = 'select';
  @observable accessor search = '';
  @observable accessor stopping = false;
  readonly selected = observable.set<string>();
  readonly results = observable.map<string, string>();
  @observableRef accessor plan: Group[] = [];
  readonly scope;
  constructor(
    readonly groups: Group[],
    connection: GitLabConnection,
  ) {
    const { id, gitlabUrl, credentialsRevision } = connection;
    this.scope = { id, gitlabUrl, credentialsRevision };
  }
  @computed get filtering() {
    return this.phase === 'select';
  }
  @computed get visible() {
    if (!this.filtering) return this.plan;
    const query = this.search.trim().toLowerCase();
    return query
      ? filterBranches(this.groups, ({ branch }, row) =>
          [row.entry.path, branch.name, branch.latest, branch.sha].some(
            (value) => value?.toLowerCase().includes(query),
          ),
        )
      : this.groups;
  }
  @computed get total() {
    return branchTotal(this.visible);
  }
  @computed get selectedVisible() {
    return this.visible.reduce(
      (count, group) =>
        count + group.items.filter(({ key }) => this.selected.has(key)).length,
      0,
    );
  }
  @computed get removed() {
    return [...this.results.values()].filter((result) => result === '').length;
  }
  @actionBound setSearch(value: string) {
    if (this.filtering) this.search = value;
  }
  @actionBound toggle(item: Candidate) {
    if (!this.filtering) return;
    if (!this.selected.delete(item.key)) this.selected.add(item.key);
  }
  @actionBound toggleVisible(enabled: boolean) {
    if (!this.filtering) return;
    for (const group of this.visible)
      for (const { key } of group.items) {
        if (enabled) this.selected.add(key);
        else this.selected.delete(key);
      }
  }
  @actionBound preview() {
    if (!this.filtering) return;
    this.plan = filterBranches(this.groups, (item) =>
      this.selected.has(item.key),
    );
    if (this.plan.length) this.phase = 'confirm';
  }
  @actionBound back() {
    if (this.phase === 'confirm') this.phase = 'select';
  }
  @actionBound stop() {
    if (this.phase === 'running') this.stopping = true;
  }
  @actionBound async run(
    active: () => GitLabConnection | undefined | null,
    remove: Remove,
  ) {
    if (this.phase !== 'confirm' || !this.plan.length) return;
    this.phase = 'running';
    // Different repositories can run concurrently. Within a repository,
    // every operation must start from the previous verified result.
    await processCopies(this.plan, async (group) => {
      let row = group.row;
      for (const { branch, key } of group.items) {
        if (this.stopping) break;
        const account = active();
        if (
          !account ||
          !sameScope(account, this.scope) ||
          row.entry.connectionId !== account.id
        )
          break;
        const expected = row.snapshot?.checkout;
        if (!expected?.head || !syncedDefault(row)) break;
        let next: CopyRow;
        try {
          next = await remove(row, {
            kind: 'delete',
            expected,
            branch: branch.name,
            sha: branch.sha,
            syncedHead: expected.head,
          });
        } catch {
          next = { entry: row.entry, error: t('sync.failed') };
        }
        const error =
          next.error ||
          (!next.snapshot ||
          !verifiedCheckout(row, next.snapshot) ||
          next.snapshot.branches.some((item) => item.name === branch.name)
            ? t('localCopies.checkoutChanged')
            : '');
        runInAction(() => this.results.set(key, error));
        if (error) break;
        row = next;
      }
    });
    runInAction(() => {
      this.phase = 'report';
    });
  }
}
