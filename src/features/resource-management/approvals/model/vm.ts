import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import {
  type ApprovalChange,
  type ApprovalReport,
  type ApprovalScope,
  mayEditRules,
  resourceKey,
} from '@/shared/api/gitlab/endpoints/projects/approvals/contracts';
import { readApprovals } from '@/shared/api/gitlab/endpoints/projects/approvals/read';
import type { ApprovalRule } from '@/shared/api/gitlab/endpoints/projects/approvals/rules';
import {
  type PolicyPatch,
  type ResetMode,
  resetMode,
  resetPatch,
  type switches,
} from '@/shared/api/gitlab/endpoints/projects/approvals/settings';
import { saveApprovals } from '@/shared/api/gitlab/endpoints/projects/approvals/write';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { refreshApprovals } from './cache';
import { RuleDraft } from './draft';
import { enabled, preview } from './summary';

type Props = ApprovalScope & { onClose: () => void };
type Switch = (typeof switches)[number];
type Tab = 'settings' | 'rules';
function problem(error: unknown): MessageKey {
  if (
    error instanceof LocalizedError &&
    (error.key.startsWith('approvalDefaults.') ||
      error.key === 'approvalRules.duplicate')
  )
    return error.key;
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return 'approvalDefaults.denied';
  return 'approvalRules.readFailed';
}

export class ApprovalSettingsVM extends WorkspaceVM<Props> {
  readonly scope: ApprovalScope = {
    connection: { ...this.payload.connection },
    id: this.payload.id,
    kind: this.payload.kind,
    fullPath: this.payload.fullPath,
  };
  @observableRef accessor report: ApprovalReport | undefined;
  @observableRef accessor patch: PolicyPatch = {};
  @observableRef accessor draft: RuleDraft | undefined;
  @observableRef accessor remove: ApprovalRule | undefined;
  @observableRef accessor review: ApprovalChange | undefined;
  @observable accessor tab: Tab = 'settings';
  @observable accessor confirmation = '';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor feedback = false;
  @observable accessor error: MessageKey | undefined;

  protected override willMount() {
    this.unmountSignal.addEventListener('abort', () => this.draft?.dispose(), {
      once: true,
    });
    void this.refresh();
  }
  get group() {
    return this.scope.kind === 'groups';
  }
  get online() {
    return isOnline();
  }
  get current() {
    const { connection } = this.scope;
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.gitlabUrl === connection.gitlabUrl &&
      active.gitToken === connection.gitToken &&
      active.credentialsRevision === connection.credentialsRevision &&
      resourceKey(this.payload) === resourceKey(this.scope)
    );
  }
  get title(): MessageKey {
    if (this.review) return 'approvalDefaults.review';
    if (this.remove) return 'approvalRules.remove';
    if (this.draft)
      return this.draft.initial ? 'approvalRules.edit' : 'approvalRules.new';
    return 'approvalDefaults.title';
  }
  get settingsDirty() {
    return !!Object.keys(this.patch).length;
  }
  get editing() {
    return !!(this.draft || this.remove);
  }
  get dirty() {
    return !!(this.settingsDirty || this.draft?.dirty);
  }
  get blocked() {
    return (
      this.error === 'approvalDefaults.changed' ||
      this.error === 'approvalDefaults.denied' ||
      this.error === 'approvalDefaults.uncertain'
    );
  }
  get writable() {
    return !!(
      this.current &&
      this.online &&
      !this.loading &&
      !this.writing &&
      !this.blocked &&
      this.report?.access.editable
    );
  }
  get ruleAccess() {
    return !!(this.report && mayEditRules(this.report));
  }
  get canSubmit() {
    if (!this.writable) return false;
    if (this.review) return true;
    if (this.tab === 'settings') return this.settingsDirty;
    if (!this.ruleAccess) return false;
    if (this.remove)
      return !this.group && this.confirmation === this.remove.name;
    return !!this.draft?.ready;
  }
  get summary() {
    return (
      this.report &&
      this.review &&
      preview(this.report, this.review, this.group)
    );
  }
  checked(key: Switch) {
    const value = this.patch[key] ?? this.report?.policy[key].value;
    return value == null ? undefined : enabled(key, value);
  }
  @actionBound toggle(key: Switch, value: boolean) {
    const setting = this.report?.policy[key];
    if (!this.writable || this.review || setting?.value == null || setting.lock)
      return;
    const patch = { ...this.patch };
    const next = enabled(key, value);
    if (next === setting.value) delete patch[key];
    else patch[key] = next;
    this.patch = patch;
    this.clearFeedback();
  }
  get reset() {
    return this.report && resetMode(this.report.policy, this.patch);
  }
  canReset(mode: ResetMode) {
    return !!(this.report && resetPatch(this.report.policy, mode));
  }
  @actionBound chooseReset(mode: ResetMode) {
    if (!this.writable || !this.report || this.review) return;
    const next = resetPatch(this.report.policy, mode);
    if (!next) return;
    const patch = { ...this.patch };
    delete patch.retain_approvals_on_push;
    delete patch.selective_code_owner_removals;
    this.patch = { ...patch, ...next };
    this.clearFeedback();
  }
  private clearFeedback() {
    this.feedback = false;
    if (!this.blocked) this.error = undefined;
  }
  @actionBound switchTab(tab: Tab) {
    if (this.writing || this.review || this.editing) return;
    this.tab = tab;
    this.clearFeedback();
  }
  @actionBound start(rule?: ApprovalRule, remove = false) {
    if (
      !this.writable ||
      !this.ruleAccess ||
      !this.report?.rules ||
      this.tab !== 'rules' ||
      this.review ||
      this.editing ||
      (rule && (!rule.editable || !this.report.rules.includes(rule)))
    )
      return;
    if (remove) {
      if (this.group || !rule) return;
      this.remove = rule;
      this.confirmation = '';
    } else this.draft = new RuleDraft(this.scope, this.report.rules, rule);
    this.clearFeedback();
  }
  @actionBound setConfirmation(value: string) {
    if (this.writing || !this.remove) return;
    this.confirmation = value;
  }
  private clearEditor() {
    this.draft?.dispose();
    this.draft = undefined;
    this.remove = undefined;
    this.confirmation = '';
    this.review = undefined;
  }
  @actionBound back() {
    if (this.writing) return;
    if (this.review) this.review = undefined;
    else if (this.editing) this.clearEditor();
    else this.payload.onClose();
  }
  @actionBound async refresh() {
    if (!this.current || !this.online || this.loading || this.writing) return;
    this.clearEditor();
    this.report = undefined;
    this.patch = {};
    this.loading = true;
    this.error = undefined;
    this.feedback = false;
    try {
      const report = await readApprovals(this.scope, this.unmountSignal);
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
  private proposal(): ApprovalChange | undefined {
    if (this.tab === 'settings')
      return { type: 'settings', patch: { ...this.patch }, confirmed: true };
    if (this.remove)
      return {
        type: 'delete',
        id: this.remove.id,
        confirmation: this.confirmation,
      };
    if (!this.draft) return;
    const { initial, fields } = this.draft;
    return initial
      ? { type: 'edit', id: initial.id, fields, confirmed: true }
      : { type: 'create', fields, confirmed: true };
  }
  @actionBound async submit() {
    if (!this.canSubmit || !this.report) return;
    this.clearFeedback();
    const change = this.review ?? this.proposal();
    if (!change) return;
    if (!this.review && change.type !== 'delete') {
      this.review = change;
      return;
    }
    this.writing = true;
    try {
      const saved = await saveApprovals(
        this.scope,
        this.report,
        change,
        this.unmountSignal,
        () => this.current && this.online,
      );
      if (this.current)
        runInAction(() => {
          this.report = saved;
          if (change.type === 'settings') this.patch = {};
          this.clearEditor();
          this.feedback = true;
          refreshApprovals(this.scope);
        });
    } catch (error) {
      if (this.current)
        runInAction(() => {
          this.error = problem(error);
          this.review = undefined;
          if (this.error === 'approvalDefaults.uncertain')
            refreshApprovals(this.scope);
        });
    } finally {
      runInAction(() => {
        this.writing = false;
      });
    }
  }
}
