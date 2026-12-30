import {
  actionBound,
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
import { manageRules } from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/access';
import {
  type Approver,
  changed,
  endpoints,
  type Fields,
  type Management,
  memberKey,
  type Operation,
  type Report,
  type Rule,
  type Scope,
  sameFields,
} from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/contracts';
import {
  hasDefaults,
  mayManage,
  readReport,
} from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/report';
import {
  needsConfirmation,
  saveRule,
  validFields,
} from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/save';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import { refreshAfterWrite } from '@/shared/api/gitlab/queries/core/refresh-after-write';
import {
  invalidateMergeRequestLists,
  patchMergeRequestDetail,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { ApprovalSearch } from './search';

interface Props {
  project: GitLabProjectDC;
  request: GitLabMergeRequestDC;
  connection: GitLabConnection;
  onClose: () => void;
  onChanged: () => void;
}
function problem(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('approvalRules.'))
    return error.key;
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return 'approvalRules.denied';
  return 'approvalRules.readFailed';
}
const titleKeys = {
  summary: 'approvalRules.title',
  create: 'approvalRules.new',
  edit: 'approvalRules.edit',
  delete: 'approvalRules.remove',
} as const;

export class ApprovalRulesVM extends WorkspaceVM<Props> {
  readonly scope: Scope = {
    connection: { ...this.payload.connection },
    projectId: this.payload.project.id,
    projectPath: this.payload.project.path_with_namespace,
    iid: this.payload.request.iid,
    id: this.payload.request.id,
    sha: this.payload.request.sha ?? this.payload.request.diff_refs?.head_sha,
    source: this.payload.request.source_branch,
    target: this.payload.request.target_branch,
  };
  readonly search = new ApprovalSearch(this.scope, this.unmountSignal);
  @observableRef accessor report: Report | undefined;
  @observableRef accessor management: Management | undefined;
  @observableRef accessor selected: Rule | undefined;
  @observable accessor pane: keyof typeof titleKeys = 'summary';
  @observable accessor loading = false;
  @observable accessor writing = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor name = '';
  @observable accessor required = '1';
  @observableRef accessor members: Approver[] = [];
  @observable accessor confirm = false;
  @observable accessor confirmation = '';
  protected override willMount() {
    void this.load();
  }
  get title() {
    return titleKeys[this.pane];
  }
  get online() {
    return isOnline();
  }
  get access() {
    return this.management?.access;
  }
  get blocked() {
    return [
      'approvalRules.changed',
      'approvalRules.denied',
      'approvalRules.uncertain',
    ].includes(this.error ?? '');
  }
  get canManage() {
    return (
      this.report &&
      mayManage(this.report) &&
      this.payload.request.state === 'opened'
    );
  }
  get defaults() {
    return this.report && hasDefaults(this.report);
  }
  get current() {
    const { project, request } = this.payload;
    const { connection, sha } = this.scope;
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === connection.id &&
      active.credentialsRevision === connection.credentialsRevision &&
      active.gitToken === connection.gitToken &&
      active.gitlabUrl === connection.gitlabUrl &&
      this.scope.projectId === project.id &&
      this.scope.projectPath === project.path_with_namespace &&
      request?.id === this.scope.id &&
      request.iid === this.scope.iid &&
      (!request.project_id || request.project_id === project.id) &&
      request.target_branch === this.scope.target &&
      request.source_branch === this.scope.source &&
      (request.sha ?? request.diff_refs?.head_sha) === sha &&
      request.state === 'opened'
    );
  }
  get fields(): Fields {
    return {
      name: this.name.trim(),
      required: this.required.trim() ? Number(this.required) : Number.NaN,
      members: this.members,
    };
  }
  get dirty() {
    if (this.pane === 'summary' || this.blocked) return false;
    if (this.pane === 'delete') return !!this.confirmation;
    if (this.selected) return !sameFields(this.fields, this.selected);
    return !!this.name || this.required !== '1' || !!this.members.length;
  }
  get needsConfirmation() {
    return needsConfirmation(this.fields, this.selected);
  }
  get invalid() {
    if (!this.members.length) return 'approvalRules.noApprovers' as const;
    if (!validFields({ ...this.fields, name: this.fields.name || '_' }))
      return 'approvalRules.invalid' as const;
    return undefined;
  }
  get canSubmit() {
    if (
      !this.current ||
      !this.online ||
      this.loading ||
      this.writing ||
      this.blocked ||
      this.pane === 'summary' ||
      !this.management
    )
      return false;
    if (this.pane === 'delete')
      return this.confirmation === this.selected?.name;
    return (
      this.dirty &&
      validFields(this.fields) &&
      (!this.needsConfirmation || this.confirm)
    );
  }
  @actionBound async load() {
    if (this.loading || this.writing || this.pane !== 'summary') return;
    this.loading = true;
    this.error = undefined;
    this.management = undefined;
    this.report = undefined;
    await this.run(async () => {
      const report = await readReport(this.scope, this.unmountSignal);
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.report = report;
        });
    });
  }
  @actionBound async manage() {
    if (
      !this.report ||
      !this.canManage ||
      this.management ||
      this.loading ||
      this.blocked ||
      !this.online
    )
      return;
    this.loading = true;
    this.error = undefined;
    const report = this.report;
    await this.run(async () => {
      const management = await manageRules(
        this.scope,
        report,
        this.unmountSignal,
      );
      if (!this.current) throw changed();
      runInAction(() => {
        this.management = management;
      });
    });
  }
  private async run(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (error) {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.error = problem(error);
        });
    } finally {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.loading = false;
        });
    }
  }
  editable(rule: Rule) {
    return !!this.access?.editable.includes(rule.id) && rule.editable;
  }
  @actionBound open(pane: 'create' | 'edit' | 'delete', rule?: Rule) {
    if (
      !this.current ||
      this.writing ||
      this.loading ||
      this.blocked ||
      this.pane !== 'summary' ||
      !this.access
    )
      return;
    if (pane === 'create' ? !this.access.add : !rule || !this.editable(rule))
      return;
    this.pane = pane;
    this.selected = rule;
    this.name = rule?.name ?? '';
    this.required = String(rule?.required ?? 1);
    this.members = rule?.members ?? [];
    this.confirm = false;
    this.confirmation = '';
    this.error = undefined;
    this.search.reset();
  }
  @actionBound set(field: 'name' | 'required' | 'confirmation', value: string) {
    if (this.writing || this.blocked) return;
    this[field] = value;
    if (field === 'required') this.confirm = false;
    this.error = undefined;
  }
  @actionBound check(value: boolean) {
    if (!this.writing && !this.blocked) this.confirm = value;
  }
  has(item: Approver) {
    return this.members.some(
      (current) => memberKey(current) === memberKey(item),
    );
  }
  @actionBound toggle(item: Approver) {
    if (this.writing || this.blocked) return;
    if (this.has(item))
      this.members = this.members.filter(
        (member) => memberKey(member) !== memberKey(item),
      );
    else if (this.search.results.includes(item))
      this.members = [...this.members, item];
    this.confirm = false;
    this.error = undefined;
  }
  @actionBound back() {
    if (this.writing) return;
    if (this.pane === 'summary') this.payload.onClose();
    else {
      this.pane = 'summary';
      this.search.reset();
      this.selected = undefined;
      if (this.blocked) void this.load();
      else this.error = undefined;
    }
  }
  private operation(): Operation {
    if (this.pane === 'create')
      return { kind: 'create', fields: this.fields, confirm: this.confirm };
    if (this.selected && this.pane === 'edit')
      return {
        kind: 'edit',
        id: this.selected.id,
        fields: this.fields,
        confirm: this.confirm,
      };
    if (this.selected && this.pane === 'delete')
      return {
        kind: 'delete',
        id: this.selected.id,
        confirmation: this.confirmation,
      };
    throw changed();
  }
  private refresh() {
    const { projectId, iid, connection } = this.scope;
    const { approvals, rules, state } = endpoints(this.scope);
    for (const path of [approvals, rules, state])
      refreshAfterWrite({ queryKey: gitlabRestResourceKey(connection, path) });
    invalidateMergeRequestLists(connection, projectId);
    patchMergeRequestDetail(connection, projectId, iid, {}, true);
    if (this.current) this.payload.onChanged();
  }
  @actionBound async submit() {
    if (!this.canSubmit || !this.management) return;
    this.writing = true;
    this.error = undefined;
    const signal = this.unmountSignal;
    try {
      await saveRule(
        this.scope,
        this.management,
        this.operation(),
        signal,
        () => this.current,
      );
      this.refresh();
      if (!signal.aborted) {
        runInAction(() => {
          this.writing = false;
          this.back();
          void this.load();
        });
      }
    } catch (error) {
      const key = problem(error);
      if (key === 'approvalRules.uncertain') this.refresh();
      if (!signal.aborted)
        runInAction(() => {
          this.error = key;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.writing = false;
        });
    }
  }
}
