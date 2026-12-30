import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';

import {
  keyFor,
  type PlanningAccess,
  type PlanningScope,
  parentScope,
} from '@/shared/api/gitlab/endpoints/projects/planning/scope';
import type { MessageKey } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { Navigate } from '../navigation/related';
import { refreshPlanning } from './cache';

type Props = PlanningScope & {
  onClose: () => void;
  navigate: Navigate;
  focusId?: number;
};
interface Frame<Filter> {
  scope: PlanningScope;
  filter: Filter;
  query: string;
  limit: number;
  expanded?: number;
}
type Report<Item> = { items: Item[]; access: PlanningAccess };
type Review<Item, Change extends { type: string }> = {
  item: Item;
  type: Extract<Change, { confirmation: string }>['type'];
};
const batch = 40;

export abstract class PlanningVM<
  Item extends { id: number; own: boolean },
  Draft extends { dirty: boolean },
  Filter extends string,
  Change extends { type: string },
> extends WorkspaceVM<Props> {
  protected abstract readonly kind: 'labels' | 'milestones' | 'badges';
  protected abstract readonly filters: readonly Filter[];
  protected abstract readonly read: (
    scope: PlanningScope,
    signal: AbortSignal,
  ) => Promise<Report<Item>>;
  protected abstract readonly save: (
    scope: PlanningScope,
    report: Report<Item>,
    change: Change,
    signal: AbortSignal,
    valid: () => boolean,
  ) => Promise<Report<Item>>;
  protected abstract readonly problem: (error: unknown) => { key: MessageKey };
  protected abstract afterSave(change: Change): void;
  protected abstract titleOf(item: Item): string;
  protected abstract list(items: Item[], filter: Filter, query: string): Item[];
  readonly root: PlanningScope = {
    connection: { ...this.payload.connection },
    kind: this.payload.kind,
    id: this.payload.id,
    fullPath: this.payload.fullPath,
  };
  @observableRef accessor scope = this.root;
  @observableRef accessor report: Report<Item> | undefined;
  @observableRef accessor draft: Draft | undefined;
  @observableRef accessor review: Review<Item, Change> | undefined;
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor feedback = false;
  @observable accessor confirmation = '';
  @observable accessor query = '';
  @observable accessor filter!: Filter;
  @observable accessor limit = batch;
  @observable accessor expanded: number | undefined;
  private stack: Frame<Filter>[] = [];
  private actor?: string;
  protected override willMount() {
    this.filter = this.filters[0];
    this.expanded = this.payload.focusId;
    void this.refresh();
  }
  get online() {
    return isOnline();
  }
  get current() {
    const { connection } = this.root;
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.gitToken === connection.gitToken &&
      active.credentialsRevision === connection.credentialsRevision &&
      keyFor(this.payload, this.kind) === keyFor(this.root, this.kind)
    );
  }
  get main() {
    return !this.draft && !this.review;
  }
  get dirty() {
    return !!this.draft?.dirty;
  }
  get blocked() {
    return (
      this.error === 'resourceLabels.changed' ||
      this.error === 'resourceLabels.uncertain' ||
      this.error === 'resourceLabels.denied' ||
      this.error === 'resourceLabels.locked' ||
      this.error === 'milestones.changed' ||
      this.error === 'milestones.uncertain' ||
      this.error === 'milestones.denied' ||
      this.error === 'badges.changed' ||
      this.error === 'badges.uncertain' ||
      this.error === 'badges.denied'
    );
  }
  get writable() {
    return (
      !!this.report &&
      this.current &&
      this.online &&
      !this.loading &&
      !this.writing &&
      !this.blocked
    );
  }
  get nested() {
    return this.scope !== this.root;
  }
  @computed get results() {
    return this.list(this.report?.items ?? [], this.filter, this.query);
  }
  @computed get visible() {
    return this.results.slice(0, this.limit);
  }
  @actionBound search(query: string, filter = this.filter) {
    if (!this.filters.includes(filter)) return;
    this.query = query;
    this.filter = filter;
    this.expanded = undefined;
    this.limit = batch;
    this.feedback = false;
  }
  @actionBound filterBy(value: string) {
    const filter = this.filters.find((name) => name === value);
    if (filter) this.search(this.query, filter);
  }
  @actionBound more() {
    this.limit += batch;
  }
  @actionBound expand(item: Item) {
    this.expanded = this.expanded === item.id ? undefined : item.id;
  }
  @actionBound setConfirmation(value: string) {
    this.confirmation = value;
  }
  editable(item: Item) {
    return !!(
      this.report?.access.manage &&
      item.own &&
      this.report.items.includes(item)
    );
  }
  private reset() {
    this.draft = undefined;
    this.review = undefined;
    this.confirmation = '';
  }
  @actionBound openParent(item: Item) {
    const parent = this.report?.access.parent;
    if (
      !this.main ||
      !this.writable ||
      !parent ||
      item.own ||
      !this.report?.items.includes(item)
    )
      return;
    const { scope, query, filter, limit, expanded } = this;
    this.stack.push({ scope, query, filter, limit, expanded });
    this.scope = parentScope(scope, parent);
    this.search(this.titleOf(item), 'all' as Filter);
    this.expanded = item.id;
    void this.refresh();
  }
  @actionBound back() {
    if (this.writing) return;
    if (!this.main) {
      this.reset();
      if (!this.blocked) this.error = undefined;
      return;
    }
    if (!this.nested || this.loading || !this.online)
      return this.payload.onClose();
    const frame = this.stack.pop();
    if (!frame) return this.payload.onClose();
    Object.assign(this, frame);
    void this.refresh();
  }
  @actionBound async refresh() {
    if (!this.current || !this.online || this.loading || this.writing) return;
    this.reset();
    this.report = undefined;
    this.feedback = false;
    this.error = undefined;
    this.loading = true;
    try {
      const report = await this.read(this.scope, this.unmountSignal);
      if (this.current)
        runInAction(() => {
          if (this.actor && this.actor !== report.access.actor)
            this.error =
              this.kind === 'labels'
                ? 'resourceLabels.changed'
                : this.kind === 'badges'
                  ? 'badges.changed'
                  : 'milestones.changed';
          else {
            this.actor = report.access.actor;
            this.report = report;
          }
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = this.problem(error).key;
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  protected async write(change: Change) {
    if (!this.report) return;
    const { report, scope } = this;
    this.error = undefined;
    this.feedback = false;
    this.writing = true;
    try {
      const saved = await this.save(
        scope,
        report,
        change,
        this.unmountSignal,
        () => this.current && this.online && scope === this.scope,
      );
      refreshPlanning(scope, change.type === 'promote', this.kind);
      if (this.current)
        runInAction(() => {
          this.report = saved;
          this.reset();
          this.afterSave(change);
          this.feedback = true;
        });
    } catch (error) {
      const problem = this.problem(error).key;
      if (
        problem === 'resourceLabels.uncertain' ||
        problem === 'milestones.uncertain' ||
        problem === 'badges.uncertain'
      )
        refreshPlanning(scope, change.type === 'promote', this.kind);
      if (this.current)
        runInAction(() => {
          this.error = problem;
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
