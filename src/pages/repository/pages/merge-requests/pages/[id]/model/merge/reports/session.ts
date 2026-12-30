import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import {
  type ExternalCheck,
  loadExternal,
  retryExternal,
} from '@/shared/api/gitlab/endpoints/merge-requests/reports/external';
import {
  developerAccess,
  ReportError,
  type ReportScope,
} from '@/shared/api/gitlab/endpoints/merge-requests/reports/scope';
import { loadTrain } from '@/shared/api/gitlab/endpoints/merge-requests/reports/train';
import { reviewRevision } from '@/shared/api/gitlab/endpoints/merge-requests/versions/review-head';
import type { MessageKey } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { MrInfoModel } from '../../mr-info';

export type ReportKind = 'train' | 'external';
export type ReportPlace = 'dialog' | 'panel';

function explain(error: unknown): MessageKey {
  if (error instanceof ReportError) return `mrReports.${error.reason}`;
  const status = error instanceof Error && 'status' in error ? error.status : 0;
  if (status === 401 || status === 403 || status === 404)
    return 'mrReports.denied';
  if (status === 422 || status === 409) return 'mrReports.changed';
  return 'mrReports.failed';
}
export class MergeReports {
  @observableRef accessor active:
    | { kind: ReportKind; place: ReportPlace }
    | undefined;
  @observableRef accessor train:
    | Awaited<ReturnType<typeof loadTrain>>
    | undefined;
  @observableRef accessor external:
    | Awaited<ReturnType<typeof loadExternal>>
    | undefined;
  @observableRef accessor candidate: ExternalCheck | undefined;
  @observable accessor issue: MessageKey | undefined;
  @observable accessor accepted = false;
  @observable accessor loading = false;
  @observable accessor saving = false;
  private request?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly info: MrInfoModel,
    private readonly signal: AbortSignal,
    private readonly options: () => { train: boolean; external: boolean },
    private readonly invalidate: () => void,
  ) {
    reaction(() => this.key, this.reset, { signal });
    reaction(
      () => {
        if (!this.active) return;
        return this.active.kind === 'train'
          ? this.showTrain
          : this.showExternal;
      },
      (visible) => {
        if (visible === false) this.reset();
      },
      { signal },
    );
    signal.addEventListener('abort', this.reset, { once: true });
    if (typeof document !== 'undefined')
      document.addEventListener('visibilitychange', this.onVisibility, {
        signal,
      });
  }

  @computed get scope(): ReportScope | undefined {
    const target = this.info.mergeContext;
    const mr = this.info.mergeRequestDetail;
    if (
      !target ||
      !mr ||
      mr.iid !== target.mergeRequestIid ||
      mr.project_id !== target.project.id ||
      !reviewRevision(mr, true)
    )
      return undefined;
    return { connection: target.connection, project: target.project, mr };
  }

  @computed private get key() {
    const scope = this.scope;
    if (!scope || !isOnline()) return '';
    const { project, connection, mr } = scope;
    return JSON.stringify([
      connection.id,
      connection.gitlabUrl,
      connection.credentialsRevision,
      project.id,
      project.path_with_namespace,
      reviewRevision(mr, true),
      mr.merge_when_pipeline_succeeds,
      project.merge_trains_enabled,
      project.only_allow_merge_if_all_status_checks_passed,
    ]);
  }

  @computed get online() {
    return !!this.key && !this.signal.aborted;
  }
  @computed get showTrain() {
    const scope = this.scope;
    if (!scope) return false;
    const { project } = scope;
    const known =
      project.permissions?.project_access?.access_level != null ||
      project.permissions?.group_access?.access_level != null;
    return (
      (!known || developerAccess(project)) &&
      (project.merge_trains_enabled === true || this.options().train)
    );
  }
  @computed get showExternal() {
    const scope = this.scope;
    return (
      !!scope &&
      (typeof scope.project.only_allow_merge_if_all_status_checks_passed ===
        'boolean' ||
        scope.mr.detailed_merge_status === 'status_checks_must_pass' ||
        this.options().external)
    );
  }
  @computed get ready() {
    return (
      this.online &&
      !this.loading &&
      !this.saving &&
      !this.info.actionInProgress
    );
  }
  @computed get canRetry() {
    return (
      this.ready &&
      this.external?.canRetry === true &&
      this.info.canReviewCurrentHead
    );
  }
  @computed get currentCar() {
    return this.train?.ordered[this.train.index];
  }
  private get pending() {
    return (
      !!this.train?.ordered.length ||
      this.external?.items.some((item) => item.status === 'pending')
    );
  }
  @actionBound private reset() {
    clearTimeout(this.timer);
    this.request?.abort();
    this.request = undefined;
    this.active = undefined;
    this.train = undefined;
    this.external = undefined;
    this.issue = undefined;
    this.candidate = undefined;
    this.accepted = false;
    this.loading = false;
    this.saving = false;
  }
  @actionBound close(place: ReportPlace) {
    if (this.active?.place === place) this.reset();
  }
  @actionBound toggle(place: ReportPlace, kind: ReportKind) {
    if (this.saving) return;
    const collapsed = this.active?.place === place && this.active.kind === kind;
    this.reset();
    if (
      collapsed ||
      !this.online ||
      !(kind === 'train' ? this.showTrain : this.showExternal)
    )
      return;
    this.active = { place, kind };
    void this.refresh();
  }
  @actionBound private onVisibility() {
    if (document.hidden) clearTimeout(this.timer);
    else if (this.pending && this.ready && !this.candidate) void this.refresh();
  }
  private poll() {
    clearTimeout(this.timer);
    if (
      !this.active ||
      !this.pending ||
      !this.online ||
      this.candidate ||
      this.issue ||
      (typeof document !== 'undefined' && document.hidden)
    )
      return;
    this.timer = setTimeout(() => void this.refresh(), 10000);
  }
  @actionBound async refresh() {
    if (!this.active || !this.ready || !this.scope || this.candidate) return;
    clearTimeout(this.timer);
    const request = new AbortController();
    this.request = request;
    const scope = this.scope;
    const key = this.key;
    this.issue = undefined;
    this.loading = true;
    try {
      if (this.active.kind === 'train') {
        const train = await loadTrain(scope, request.signal);
        if (!request.signal.aborted && key === this.key)
          runInAction(() => {
            this.train = train;
          });
      } else {
        const external = await loadExternal(scope, request.signal);
        if (!request.signal.aborted && key === this.key)
          runInAction(() => {
            this.external = external;
          });
      }
    } catch (error) {
      if (!request.signal.aborted && key === this.key)
        runInAction(() => {
          this.train = undefined;
          this.external = undefined;
          this.issue = explain(error);
        });
    } finally {
      if (this.request === request)
        runInAction(() => {
          this.loading = false;
          this.request = undefined;
          this.poll();
        });
    }
  }
  @actionBound select(item?: ExternalCheck) {
    if (this.saving) return;
    if (!item) {
      this.candidate = undefined;
      this.poll();
      return;
    }
    if (
      !this.canRetry ||
      item.status !== 'failed' ||
      !this.external?.items.includes(item)
    )
      return;
    clearTimeout(this.timer);
    this.accepted = false;
    this.candidate = item;
  }
  @actionBound async retry() {
    const item = this.candidate;
    const scope = this.scope;
    if (!scope || !item || !this.canRetry) return;
    const key = this.key;
    const request = new AbortController();
    this.request = request;
    this.saving = true;
    this.issue = undefined;
    try {
      await retryExternal(
        scope,
        item,
        request.signal,
        () =>
          this.key === key &&
          this.candidate === item &&
          this.info.canReviewCurrentHead &&
          !this.info.actionInProgress,
      );
      if (request.signal.aborted || key !== this.key) return;
      runInAction(() => {
        this.accepted = true;
      });
      this.invalidate();
    } catch (error) {
      if (!request.signal.aborted && key === this.key)
        runInAction(() => {
          this.external = undefined;
          this.issue = explain(error);
        });
    } finally {
      if (this.request === request)
        runInAction(() => {
          this.saving = false;
          this.request = undefined;
          this.candidate = undefined;
          if (this.accepted) void this.refresh();
        });
    }
  }
}
