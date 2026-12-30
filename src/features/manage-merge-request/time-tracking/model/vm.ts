import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import type {
  TimeAction,
  TimeEntry,
  TimeReport,
  TimeScope,
} from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/contracts';
import { parseDuration } from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/duration';
import {
  moreTime,
  readTime,
} from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/report';
import {
  previewTime,
  writeTime,
} from '@/shared/api/gitlab/endpoints/merge-requests/time-tracking/write';
import {
  invalidateMergeRequestLists,
  patchMergeRequestDetail,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';

interface Props {
  connection: GitLabConnection;
  project: GitLabProjectDC;
  request: GitLabMergeRequestDC;
  userId: number | null;
  onChanged: () => void;
  onClose: () => void;
}

function errorKey(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('mrTime.'))
    return error.key;
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return 'mrTime.denied';
  return 'mrTime.failed';
}

const titles = {
  report: 'mrTime.report',
  log: 'mrTime.log',
  estimate: 'issues.estimate',
  delete: 'mrTime.remove',
  resetEstimate: 'mrTime.resetEstimate',
  resetSpent: 'mrTime.resetSpent',
} as const;

export class TimeTrackingVM extends WorkspaceVM<Props> {
  readonly scope: TimeScope = {
    connection: { ...this.payload.connection },
    projectId: this.payload.project.id,
    path: this.payload.project.path_with_namespace,
    iid: this.payload.request.iid,
    requestId: this.payload.request.id,
    userId: this.payload.userId,
  };
  @observableRef accessor report: TimeReport | undefined;
  @observableRef accessor selected: TimeEntry | undefined;
  @observable accessor pane: keyof typeof titles = 'report';
  @observable accessor duration = '';
  @observable accessor summary = '';
  @observable accessor when = '';
  @observable accessor confirmation = '';
  @observable accessor query = '';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor notice: MessageKey | undefined;

  protected override willMount() {
    void this.load();
  }
  get current() {
    const { projectId, requestId, iid, path, connection, userId } = this.scope;
    const active = this.globals.stores.settings.activeConnection;
    const { project, request } = this.payload;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.credentialsRevision === connection.credentialsRevision &&
      this.payload.connection.id === connection.id &&
      project.id === projectId &&
      project.path_with_namespace === path &&
      request.project_id === projectId &&
      request.id === requestId &&
      request.iid === iid &&
      (userId === null || userId === this.payload.userId)
    );
  }
  get online() {
    return this.current && isOnline();
  }
  get busy() {
    return this.writing || this.loading;
  }
  get title() {
    return titles[this.pane];
  }
  get dirty() {
    return Boolean(
      this.duration || this.summary || this.when || this.confirmation,
    );
  }
  get danger() {
    return (
      this.pane === 'delete' ||
      this.pane === 'resetEstimate' ||
      this.pane === 'resetSpent' ||
      this.negative
    );
  }
  get blocked() {
    return this.error === 'mrTime.changed' || this.error === 'mrTime.uncertain';
  }
  get negative() {
    return this.pane === 'log' && this.duration.trim().startsWith('-');
  }
  get dateAllowed() {
    return !!this.report?.entries && !this.negative;
  }
  get dateError() {
    if (!this.when) return false;
    const ms = Date.parse(this.when);
    return !this.dateAllowed || !Number.isFinite(ms) || ms > Date.now();
  }
  @computed get filtered() {
    const entries = this.report?.entries ?? [];
    const query = this.query.trim().toLowerCase();
    return query
      ? entries.filter((entry) =>
          [entry.user.name, `@${entry.user.username}`, entry.summary].some(
            (text) => text.toLowerCase().includes(query),
          ),
        )
      : entries;
  }
  @computed get action(): TimeAction | undefined {
    switch (this.pane) {
      case 'report':
        return undefined;
      case 'estimate':
        return { kind: 'estimate', duration: this.duration };
      case 'log': {
        if (this.dateError) return undefined;
        return {
          kind: 'log',
          duration: this.duration,
          summary: this.summary.trim(),
          spentAt: this.when ? new Date(this.when).toISOString() : undefined,
        };
      }
      case 'delete':
        return this.selected && { kind: 'delete', entry: this.selected };
      default:
        return { kind: this.pane };
    }
  }
  @computed get preview() {
    const { action, report } = this;
    if (!action || !report) return undefined;
    try {
      return previewTime(report, action);
    } catch {
      return undefined;
    }
  }
  get canSubmit() {
    if (!this.online || this.busy || this.blocked || !this.preview)
      return false;
    return (
      this.pane !== 'resetSpent' ||
      this.confirmation.trim() === `!${this.scope.iid}`
    );
  }
  get invalidDuration() {
    if (!this.duration.trim() || this.dateError) return false;
    if (
      this.pane === 'estimate' &&
      parseDuration(this.duration) === this.report?.stats.time_estimate
    )
      return false;
    return !this.preview;
  }

  @actionBound async load(more = false) {
    if (!this.online || this.busy || this.pane !== 'report') return;
    const previous = this.report;
    this.error = this.notice = undefined;
    this.loading = true;
    if (!more) {
      this.query = '';
      this.report = undefined;
    }
    try {
      const report =
        more && previous
          ? await moreTime(this.scope, previous, this.unmountSignal)
          : await readTime(this.scope, this.unmountSignal);
      if (this.current)
        runInAction(() => {
          this.report = report;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = errorKey(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  @actionBound begin(pane: TimeAction['kind'], entry?: TimeEntry) {
    if (
      this.pane !== 'report' ||
      !this.report ||
      this.busy ||
      !this.online ||
      this.blocked
    )
      return;
    if (
      pane === 'delete' &&
      (!entry?.canDelete || !this.report.entries?.includes(entry))
    )
      return;
    if (pane === 'log' && !this.report.canLog) return;
    if (pane !== 'delete' && pane !== 'log' && !this.report.canManage) return;
    this.error = this.notice = undefined;
    this.selected = entry;
    this.pane = pane;
  }
  @actionBound back() {
    if (this.writing) return;
    if (this.pane === 'report') {
      this.payload.onClose();
      return;
    }
    this.clear();
    if (this.blocked) {
      this.report = undefined;
      void this.load();
    } else this.error = undefined;
  }
  private clear() {
    this.duration = this.summary = this.when = this.confirmation = '';
    this.selected = undefined;
    this.pane = 'report';
  }
  @actionBound async submit() {
    const { report, scope, action, preview } = this;
    if (!report || !action || !preview || !this.canSubmit) return;
    this.writing = true;
    this.error = this.notice = undefined;
    try {
      await writeTime(
        scope,
        report,
        action,
        this.unmountSignal,
        () => this.online,
      );
      invalidateMergeRequestLists(scope.connection, scope.projectId);
      patchMergeRequestDetail(
        scope.connection,
        scope.projectId,
        scope.iid,
        {},
        true,
      );
      if (!this.current) return;
      this.payload.onChanged();
      runInAction(() => {
        this.clear();
        this.report = undefined;
        this.query = '';
        this.notice = 'mrTime.changedAfterSave';
      });
      const updated = await readTime(scope, this.unmountSignal);
      if (!this.current) return;
      runInAction(() => {
        this.report = updated;
        if (
          updated.stats.time_estimate === preview.estimate &&
          updated.stats.total_time_spent === preview.spent &&
          updated.actor === report.actor
        )
          this.notice = 'mrTime.saved';
      });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = errorKey(error);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
