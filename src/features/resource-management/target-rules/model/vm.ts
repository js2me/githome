import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { readTargetRules } from '@/shared/api/gitlab/endpoints/projects/targets/read';
import {
  type TargetChange,
  type TargetProject,
  type TargetRule,
  type TargetRules,
  validDestination,
  validTargetName,
} from '@/shared/api/gitlab/endpoints/projects/targets/rules';
import { changeTargetRule } from '@/shared/api/gitlab/endpoints/projects/targets/write';
import { intersects } from '@/shared/lib/gitlab/protection/patterns';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';

type Props = TargetProject & { onClose: () => void };

function problem(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('targetRules.'))
    return error.key;
  if (error instanceof GitLabApiError && error.status === 404)
    return 'targetRules.noBranch';
  return 'targetRules.readFailed';
}

export class TargetRulesVM extends WorkspaceVM<Props> {
  readonly scope: TargetProject = {
    connection: { ...this.payload.connection },
    projectId: this.payload.projectId,
    projectPath: this.payload.projectPath,
  };
  @observableRef accessor report: TargetRules | undefined;
  @observableRef accessor selected: TargetRule | undefined;
  @observable accessor adding = false;
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor feedback: MessageKey | undefined;
  @observable accessor pattern = '';
  @observable accessor branch = '';

  protected override willMount() {
    void this.refresh();
  }
  get online() {
    return isOnline();
  }
  get current() {
    const active = this.globals.stores.settings.activeConnection;
    const { connection, projectId, projectPath } = this.scope;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.gitToken === connection.gitToken &&
      active.credentialsRevision === connection.credentialsRevision &&
      this.payload.projectId === projectId &&
      this.payload.projectPath === projectPath
    );
  }
  get dirty() {
    return this.adding && !!(this.pattern || this.branch);
  }
  get editing() {
    return this.adding || !!this.selected;
  }
  get blocked() {
    return (
      this.error === 'targetRules.changed' ||
      this.error === 'targetRules.unavailable' ||
      this.error === 'targetRules.unconfirmed'
    );
  }
  get canManage() {
    return (
      this.report?.editable &&
      !this.loading &&
      !this.writing &&
      this.online &&
      this.current &&
      !this.blocked
    );
  }
  get violation(): MessageKey | undefined {
    if (!this.adding) return undefined;
    const pattern = this.pattern.trim();
    if (this.pattern && !validTargetName(pattern))
      return 'targetRules.invalidName';
    if (this.report?.rules.some((rule) => rule.name === pattern))
      return 'targetRules.duplicate';
    if (this.branch && !validDestination(this.branch.trim()))
      return 'targetRules.noBranch';
    return undefined;
  }
  get overlap() {
    if (!this.adding || this.violation || !this.pattern.trim())
      return undefined;
    return this.report?.rules.find((rule) =>
      intersects(rule.name, this.pattern.trim()),
    );
  }
  get canSubmit() {
    return (
      this.canManage &&
      (this.selected ||
        (this.adding &&
          !!this.pattern.trim() &&
          !!this.branch.trim() &&
          !this.violation))
    );
  }
  @actionBound async refresh() {
    if (this.loading || this.writing || !this.current || !this.online) return;
    this.loading = true;
    this.error = this.feedback = undefined;
    this.report = undefined;
    this.selected = undefined;
    try {
      const report = await readTargetRules(this.scope, this.unmountSignal);
      if (this.current)
        runInAction(() => {
          this.report = report;
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
  @actionBound edit(item?: TargetRule) {
    if (!this.canManage || (item && !this.report?.rules.includes(item))) return;
    this.selected = item;
    this.adding = !item;
    this.feedback = this.error = undefined;
  }
  @actionBound update(key: 'pattern' | 'branch', value: string) {
    if (!this.adding || this.writing) return;
    if (!this.blocked) this.error = undefined;
    this[key] = value;
  }
  @actionBound back() {
    if (this.writing) return;
    if (!this.editing) return this.payload.onClose();
    this.adding = false;
    this.selected = undefined;
    this.branch = this.pattern = '';
    if (!this.blocked) this.error = undefined;
  }
  @actionBound async submit() {
    if (!this.canSubmit || !this.report) return;
    this.writing = true;
    this.error = this.feedback = undefined;
    const change: TargetChange = this.selected
      ? { type: 'delete', id: this.selected.id }
      : {
          type: 'create',
          name: this.pattern.trim(),
          targetBranch: this.branch.trim(),
        };
    try {
      const report = await changeTargetRule(
        this.scope,
        this.report,
        change,
        this.unmountSignal,
      );
      if (this.current)
        runInAction(() => {
          this.report = report;
          this.selected = undefined;
          this.adding = false;
          this.pattern = this.branch = '';
          this.feedback =
            change.type === 'create'
              ? 'targetRules.created'
              : 'targetRules.deleted';
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
