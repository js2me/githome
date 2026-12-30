import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  canChangeTarget,
  canDetach,
  canLink,
  canSync,
  type ForkChange,
  type ForkReport,
  type ForkScope,
  type LinkSource,
  type ProjectRef,
  scopeKey,
  validBranch,
  validPath,
} from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { readFork } from '@/shared/api/gitlab/endpoints/projects/forks/read';
import { checkSource } from '@/shared/api/gitlab/endpoints/projects/forks/source';
import {
  saveFork,
  syncProgress,
} from '@/shared/api/gitlab/endpoints/projects/forks/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { isOnline } from '@/shared/lib/query/connectivity';
import { refreshFork } from './cache';
import { ForkDirectory } from './directory';

type Panel = ForkChange['type'] | 'main' | 'branch';
function problem(error: unknown): MessageKey {
  return error instanceof LocalizedError && error.key.startsWith('forks.')
    ? error.key
    : 'forks.failed';
}

export class ForksVM extends WorkspaceVM<ForkScope & { onClose: () => void }> {
  readonly scope: ForkScope = {
    id: this.payload.id,
    fullPath: this.payload.fullPath,
    connection: { ...this.payload.connection },
  };
  readonly directory = new ForkDirectory(this.scope, this.unmountSignal);
  @observableRef accessor report: ForkReport | undefined;
  @observable accessor panel: Panel = 'main';
  @observable accessor writing = false;
  @observable accessor loading = false;
  @observable accessor confirmation = '';
  @observable accessor input = '';
  @observableRef accessor candidate: LinkSource | undefined;
  @observable accessor error: MessageKey | undefined;
  @observable accessor feedback: MessageKey | undefined;
  private pending?: ForkReport;
  private timer?: ReturnType<typeof setTimeout>;
  private polls = 0;

  protected override willMount() {
    this.unmountSignal.addEventListener(
      'abort',
      () => clearTimeout(this.timer),
      { once: true },
    );
    this.refresh();
  }
  get current() {
    const active = this.globals.stores.settings.activeConnection;
    const { connection } = this.scope;
    return (
      !this.unmountSignal.aborted &&
      scopeKey(this.scope) === scopeKey(this.payload) &&
      active?.id === connection.id &&
      active?.gitlabUrl === connection.gitlabUrl &&
      active?.gitToken === connection.gitToken &&
      active?.credentialsRevision === connection.credentialsRevision
    );
  }
  get online() {
    return isOnline();
  }
  get available() {
    return this.current && this.online && !this.loading && !this.writing;
  }
  get busySync() {
    return !!(this.pending || this.report?.comparison?.isSyncing);
  }
  get title(): MessageKey {
    if (this.panel === 'main') return 'forks.title';
    if (this.panel === 'link' && !this.candidate) return 'forks.source';
    return `forks.${this.panel}`;
  }
  get valid() {
    if (!this.available || this.panel === 'main') return false;
    if (this.panel === 'branch') return validBranch(this.input.trim());
    if (this.panel === 'link' && !this.candidate)
      return (
        validPath(this.input.trim()) &&
        this.input.trim() !== this.scope.fullPath
      );
    if (this.panel === 'link' || this.panel === 'detach')
      return this.confirmation === this.scope.fullPath;
    return true;
  }
  get branch() {
    return this.report?.branch;
  }
  private writable(panel: Panel) {
    const { report } = this;
    if (!report || this.error || this.busySync || !this.available) return false;
    switch (panel) {
      case 'sync':
        return canSync(report);
      case 'link':
        return canLink(report);
      case 'detach':
        return canDetach(report);
      case 'default':
        return canChangeTarget(report);
      case 'branch':
        return !!report.source;
      default:
        return false;
    }
  }
  @actionBound start(panel: Panel) {
    if (this.panel !== 'main' || !this.writable(panel)) return;
    this.panel = panel;
    this.input = panel === 'branch' ? (this.branch ?? '') : '';
    this.feedback = undefined;
    this.confirmation = '';
    this.candidate = undefined;
  }
  @actionBound back() {
    if (this.writing) return;
    if (this.panel === 'main') return this.payload.onClose();
    if (this.loading) return;
    this.error = undefined;
    this.confirmation = '';
    if (this.candidate) this.candidate = undefined;
    else this.panel = 'main';
  }
  @actionBound setInput(value: string) {
    this.error = undefined;
    this.input = value;
  }
  @actionBound confirm(value: string) {
    this.confirmation = value;
  }
  @actionBound open(item: ProjectRef) {
    if (!this.current || this.writing) return;
    this.payload.onClose();
    queueMicrotask(
      () =>
        void this.globals.routes.repository.open(
          { projectId: String(item.id) },
          {
            mergeQuery: false,
            query: accountQuery(this.scope.connection.id),
          },
        ),
    );
  }
  @actionBound refresh() {
    if (!this.available || this.panel !== 'main') return;
    this.directory.reset();
    void this.directory.load();
    this.polls = 0;
    void this.load();
  }
  private schedule() {
    clearTimeout(this.timer);
    if (!this.busySync || this.polls >= 5) return;
    this.timer = setTimeout(
      () => {
        if (this.available && this.panel === 'main') {
          this.polls++;
          void this.load(this.branch);
        }
      },
      this.polls < 2 ? 1600 : 4000,
    );
  }
  @actionBound private progress(next: ForkReport) {
    if (this.pending) {
      const state = syncProgress(this.pending, next);
      if (state === 'synced' || state === 'conflict') {
        this.pending = undefined;
        if (state === 'synced') refreshFork(this.scope);
      }
      this.feedback =
        state === 'pending' && this.polls >= 5
          ? 'forks.uncertain'
          : `forks.${state}`;
      if (this.polls >= 5 && state === 'pending') this.pending = undefined;
    } else if (
      this.report?.comparison?.isSyncing &&
      !next.comparison?.isSyncing
    )
      refreshFork(this.scope);
    this.report = next;
    this.schedule();
  }
  @actionBound private async load(branch?: string) {
    clearTimeout(this.timer);
    this.loading = true;
    this.error = undefined;
    this.feedback = undefined;
    try {
      const { report } = await readFork(
        this.scope,
        branch ?? this.pending?.branch,
        this.unmountSignal,
      );
      if (this.current) this.progress(report);
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.report = undefined;
          this.pending = undefined;
          this.error = problem(error);
        });
    } finally {
      if (this.current)
        runInAction(() => {
          this.loading = false;
        });
    }
  }
  @actionBound private async lookup(report: ForkReport) {
    this.loading = true;
    this.error = undefined;
    try {
      const candidate = await checkSource(
        this.scope,
        report,
        this.input.trim(),
        this.unmountSignal,
      );
      if (this.current)
        runInAction(() => {
          this.candidate = candidate;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      if (this.current)
        runInAction(() => {
          this.loading = false;
        });
    }
  }
  private operation(report: ForkReport): ForkChange | undefined {
    switch (this.panel) {
      case 'sync':
        return { type: 'sync', confirmed: true };
      case 'default':
        return { type: 'default', self: !report.targetSelf, confirmed: true };
      case 'detach':
        return { type: 'detach', confirmation: this.confirmation };
      case 'link':
        if (this.candidate)
          return {
            type: 'link',
            source: this.candidate,
            confirmation: this.confirmation,
          };
    }
  }
  @actionBound async submit() {
    const { report, panel } = this;
    if (!this.valid || !report) return;
    if (panel === 'branch') {
      this.panel = 'main';
      return this.load(this.input.trim());
    }
    if (panel === 'link' && !this.candidate) return this.lookup(report);
    if (!this.writable(panel)) return;
    const change = this.operation(report);
    if (!change) return;
    this.writing = true;
    this.feedback = undefined;
    this.error = undefined;
    try {
      const result = await saveFork(
        this.scope,
        report,
        change,
        this.unmountSignal,
        () =>
          this.current &&
          this.online &&
          this.report === report &&
          this.panel === panel &&
          JSON.stringify(change) === JSON.stringify(this.operation(report)),
      );
      refreshFork(this.scope, change.type === 'detach');
      if (this.current)
        runInAction(() => {
          this.polls = 0;
          if (change.type === 'sync') this.pending = report;
          else this.feedback = 'management.saved';
          this.progress(result.report);
        });
    } catch (error) {
      const key = problem(error);
      if (key === 'forks.uncertain')
        refreshFork(this.scope, change.type === 'detach');
      if (this.current)
        runInAction(() => {
          this.error = key;
          this.report = undefined;
          this.pending = undefined;
        });
    } finally {
      if (this.current)
        runInAction(() => {
          this.panel = 'main';
          this.input = '';
          this.candidate = undefined;
          this.confirmation = '';
          this.writing = false;
        });
    }
  }
}
