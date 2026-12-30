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
  type Label,
  type LabelChange,
  type LabelReport,
  type LabelScope,
} from '@/shared/api/gitlab/endpoints/projects/labels/contracts';
import {
  labelError,
  readLabels,
} from '@/shared/api/gitlab/endpoints/projects/labels/read';
import {
  canPromote,
  canSubscribe,
} from '@/shared/api/gitlab/endpoints/projects/labels/request';
import { saveLabel } from '@/shared/api/gitlab/endpoints/projects/labels/write';
import { parentScope } from '@/shared/api/gitlab/endpoints/projects/planning/scope';
import type { MessageKey } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { Navigate } from '../../model/navigation/related';
import { refreshLabels } from './cache';
import { LabelDraft } from './draft';
import { batch, type Filter, filters, searchLabels } from './list';

type Props = LabelScope & { onClose: () => void; navigate: Navigate };
type Frame = {
  scope: LabelScope;
  filter: Filter;
  query: string;
  limit: number;
  expanded?: number;
};
type Review = { type: 'promote' | 'delete'; item: Label };
export class LabelsVM extends WorkspaceVM<Props> {
  readonly root: LabelScope = {
    connection: { ...this.payload.connection },
    kind: this.payload.kind,
    id: this.payload.id,
    fullPath: this.payload.fullPath,
  };
  @observableRef accessor scope = this.root;
  @observableRef accessor report: LabelReport | undefined;
  @observableRef accessor draft: LabelDraft | undefined;
  @observableRef accessor review: Review | undefined;
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor feedback = false;
  @observable accessor confirmation = '';
  @observable accessor query = '';
  @observable accessor filter: Filter = 'active';
  @observable accessor limit = batch;
  @observable accessor expanded: number | undefined;
  private stack: Frame[] = [];
  private actor?: string;
  protected override willMount() {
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
      keyFor(this.payload) === keyFor(this.root)
    );
  }
  get title(): MessageKey {
    if (this.review)
      return this.review.type === 'delete'
        ? 'resourceLabels.remove'
        : 'resourceLabels.promote';
    if (this.draft)
      return this.draft.initial ? 'resourceLabels.edit' : 'resourceLabels.add';
    return 'resourceLabels.title';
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
      this.error === 'resourceLabels.locked'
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
  get duplicate() {
    const draft = this.draft;
    return (
      !!draft &&
      this.report?.items.some(
        (item) =>
          item.own && item.id !== draft.initial?.id && item.name === draft.name,
      )
    );
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.review) return this.review.item.name === this.confirmation;
    return !!this.draft?.ready && !this.duplicate;
  }
  @computed get results() {
    return searchLabels(this.report?.items ?? [], this.filter, this.query);
  }
  @computed get visible() {
    return this.results.slice(0, this.limit);
  }
  @actionBound search(query: string, filter = this.filter) {
    if (!filters.includes(filter)) return;
    this.query = query;
    this.filter = filter;
    this.expanded = undefined;
    this.limit = batch;
    this.feedback = false;
  }
  @actionBound more() {
    this.limit += batch;
  }
  @actionBound expand(item: Label) {
    this.expanded = this.expanded === item.id ? undefined : item.id;
  }
  @actionBound setConfirmation(value: string) {
    this.confirmation = value;
  }
  editable(item: Label) {
    return !!(
      this.report?.access.manage &&
      item.own &&
      this.report.items.includes(item)
    );
  }
  promotable(item: Label) {
    return this.report && canPromote(this.scope, this.report, item);
  }
  subscribable(item: Label) {
    return canSubscribe(this.scope, item);
  }
  @actionBound start(item?: Label) {
    if (
      !this.main ||
      !this.writable ||
      (item ? !this.editable(item) : !this.report?.access.create)
    )
      return;
    this.draft = new LabelDraft(item);
    this.feedback = false;
    this.error = undefined;
  }
  @actionBound confirm(item: Label, type: Review['type']) {
    if (
      !this.main ||
      !this.writable ||
      !this.editable(item) ||
      item.locked ||
      (type === 'promote' && !this.promotable(item))
    )
      return;
    this.review = { type, item };
    this.confirmation = '';
    this.feedback = false;
    this.error = undefined;
  }
  private reset() {
    this.draft = undefined;
    this.review = undefined;
    this.confirmation = '';
  }
  @actionBound openParent(item: Label) {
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
    this.search(item.name, 'all');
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
      const report = await readLabels(this.scope, this.unmountSignal);
      if (this.current)
        runInAction(() => {
          if (this.actor && this.actor !== report.access.actor)
            this.error = 'resourceLabels.changed';
          else {
            this.actor = report.access.actor;
            this.report = report;
          }
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = labelError(error).key;
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  @actionBound subscribe(item: Label) {
    if (
      !this.main ||
      !this.writable ||
      !this.report?.items.includes(item) ||
      !this.subscribable(item)
    )
      return;
    return this.write({
      type: 'subscribe',
      id: item.id,
      value: !item.subscribed,
    });
  }
  @actionBound submit() {
    if (!this.canSubmit) return;
    if (this.review)
      return this.write({
        type: this.review.type,
        id: this.review.item.id,
        confirmation: this.confirmation,
      });
    if (this.draft)
      return this.write({
        type: 'save',
        id: this.draft.initial?.id,
        fields: this.draft.fields,
      });
  }
  private saved(change: LabelChange, report: LabelReport) {
    this.report = report;
    this.reset();
    if (change.type === 'save') {
      const { name, archived } = change.fields;
      if (!this.visible.some((item) => item.own && item.name === name))
        this.search(name, archived ? 'archived' : 'active');
    } else if (change.type === 'promote')
      this.search(change.confirmation, 'inherited');
    if (change.type !== 'subscribe') this.expanded = undefined;
    this.feedback = true;
  }
  private async write(change: LabelChange) {
    if (!this.report) return;
    const { report, scope } = this;
    this.error = undefined;
    this.feedback = false;
    this.writing = true;
    try {
      const saved = await saveLabel(
        scope,
        report,
        change,
        this.unmountSignal,
        () => this.current && this.online && scope === this.scope,
      );
      refreshLabels(scope, change.type === 'promote');
      if (this.current) runInAction(() => this.saved(change, saved));
    } catch (error) {
      const problem = labelError(error).key;
      if (problem === 'resourceLabels.uncertain')
        refreshLabels(scope, change.type === 'promote');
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
