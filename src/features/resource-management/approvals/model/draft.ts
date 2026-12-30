import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  type Approver,
  memberKey,
} from '@/shared/api/gitlab/endpoints/merge-requests/approval-rules/contracts';
import { findApprovers } from '@/shared/api/gitlab/endpoints/projects/approvals/approvers';
import type { ApprovalScope } from '@/shared/api/gitlab/endpoints/projects/approvals/contracts';
import { readBranches } from '@/shared/api/gitlab/endpoints/projects/approvals/read';
import {
  type ApprovalRule,
  type Branch,
  type BranchMode,
  type RuleFields,
  sameRule,
  validRule,
} from '@/shared/api/gitlab/endpoints/projects/approvals/rules';
import type { MessageKey } from '@/shared/lib/i18n';

export class RuleDraft {
  @observable accessor name = '';
  @observable accessor required = '1';
  @observable accessor mode: BranchMode = 'all';
  @observable accessor any = false;
  @observableRef accessor members: Approver[] = [];
  @observableRef accessor branches: Branch[] = [];
  @observableRef accessor options: Branch[] | undefined;
  @observable accessor optionsPending = false;
  @observable accessor optionsFailed = false;
  @observable accessor filter = '';
  @observable accessor search = '';
  @observable accessor kind: Approver['kind'] = 'user';
  @observable accessor pending = false;
  @observable accessor failed = false;
  @observableRef accessor found: Approver[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private request?: AbortController;
  private readonly controller = new AbortController();

  constructor(
    readonly scope: ApprovalScope,
    readonly rules: ApprovalRule[],
    readonly initial?: ApprovalRule,
  ) {
    this.name = initial?.name ?? '';
    this.required = String(initial?.required ?? 1);
    this.mode = initial?.mode ?? this.defaultMode;
    this.members = initial?.members ?? [];
    this.branches = initial?.branches ?? [];
    this.any = initial?.any ?? false;
    if (this.mode === 'selected') void this.loadChoices();
  }
  private get defaultMode(): BranchMode {
    return this.scope.kind === 'projects' ? 'all' : 'protected';
  }
  get fields(): RuleFields {
    return {
      name: this.name.trim(),
      required: /^\d+$/.test(this.required)
        ? Number(this.required)
        : Number.NaN,
      any: this.any,
      members: this.any ? [] : this.members,
      mode: this.mode,
      branches: this.mode === 'selected' ? this.branches : [],
    };
  }
  get dirty() {
    if (this.initial) return !sameRule(this.fields, this.initial);
    return !!(
      this.name ||
      this.required !== '1' ||
      this.members.length ||
      this.any ||
      this.mode !== this.defaultMode ||
      this.branches.length
    );
  }
  get allowAny() {
    return !this.initial && !this.rules.some((item) => item.any);
  }
  get violation(): MessageKey | undefined {
    const fields = this.fields;
    if (
      this.rules.some(
        (item) => item !== this.initial && item.name === fields.name,
      )
    )
      return 'approvalRules.duplicate';
    if (
      fields.mode === 'selected' &&
      (!this.options ||
        !fields.branches.length ||
        fields.branches.some(
          (branch) =>
            !this.options?.some(
              (item) => item.id === branch.id && item.name === branch.name,
            ),
        ))
    )
      return 'approvalDefaults.chooseBranch';
    if (!fields.any && !fields.members.length)
      return 'approvalRules.noApprovers';
    if (!validRule({ ...fields, name: fields.name || '_' }, this.scope.kind))
      return 'approvalRules.invalid';
    return undefined;
  }
  get ready() {
    return this.dirty && !!this.fields.name && !this.violation;
  }
  @actionBound set(field: 'name' | 'required' | 'filter', value: string) {
    this[field] = value;
  }
  @actionBound chooseAny(any: boolean) {
    if (!this.allowAny) return;
    this.any = any;
    this.find(this.kind, '');
  }
  @actionBound chooseMode(mode: BranchMode) {
    if (this.scope.kind !== 'projects') return;
    this.mode = mode;
    this.filter = '';
    if (mode === 'selected' && !this.options) void this.loadChoices();
  }
  @actionBound async loadChoices() {
    const { signal } = this.controller;
    if (signal.aborted || this.optionsPending) return;
    this.optionsPending = true;
    this.optionsFailed = false;
    try {
      const items = await readBranches(this.scope, signal);
      if (!signal.aborted)
        runInAction(() => {
          this.options = items;
        });
    } catch {
      if (!signal.aborted)
        runInAction(() => {
          this.optionsFailed = true;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.optionsPending = false;
        });
    }
  }
  get visible() {
    const search = this.filter.trim().toLowerCase();
    return (this.options ?? []).filter((item) =>
      item.name.toLowerCase().includes(search),
    );
  }
  @actionBound toggleBranch(item: Branch) {
    this.branches = this.branches.some((branch) => branch.id === item.id)
      ? this.branches.filter((branch) => branch.id !== item.id)
      : [...this.branches, item].sort((a, b) => a.id - b.id);
  }
  has(item: Approver) {
    return this.members.some(
      (current) => memberKey(current) === memberKey(item),
    );
  }
  @actionBound toggle(item: Approver) {
    if (this.any) return;
    this.members = this.has(item)
      ? this.members.filter((current) => memberKey(current) !== memberKey(item))
      : [...this.members, item];
  }
  @actionBound find(kind: Approver['kind'], value: string) {
    clearTimeout(this.timer);
    this.request?.abort();
    this.kind = kind;
    this.search = value;
    this.pending = this.failed = false;
    this.found = [];
    if (!value.trim() || this.controller.signal.aborted) return;
    const request = new AbortController();
    this.request = request;
    this.pending = true;
    this.timer = setTimeout(async () => {
      const { signal } = request;
      try {
        const items = await findApprovers(this.scope, kind, value, signal);
        if (!signal.aborted)
          runInAction(() => {
            this.found = items;
          });
      } catch {
        if (!signal.aborted)
          runInAction(() => {
            this.failed = true;
          });
      } finally {
        if (!signal.aborted)
          runInAction(() => {
            this.pending = false;
          });
      }
    }, 220);
  }
  dispose() {
    clearTimeout(this.timer);
    this.request?.abort();
    this.controller.abort();
  }
}
