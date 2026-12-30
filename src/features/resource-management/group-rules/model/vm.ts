import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { ToolScope } from '@/shared/api/gitlab/endpoints/administration/tools';
import {
  editableGroupRule,
  mayRemoveProtection,
  newGroupRule,
} from '@/shared/api/gitlab/endpoints/protection/groups/grants';
import {
  applyGroupRule,
  listGroupRules,
  type RuleChange,
  verifiedGroupRule,
} from '@/shared/api/gitlab/endpoints/protection/groups/operations';
import {
  type GroupRole,
  groupRoles,
} from '@/shared/api/gitlab/endpoints/protection/groups/roles';
import type {
  Access,
  Rule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  reviewPattern,
  validBranchRuleName,
} from '@/shared/lib/gitlab/protection/patterns';
import {
  accessKey,
  type Field,
  samePermissions,
  toggle,
} from '@/shared/lib/gitlab/protection/rules';
import { type MessageKey, t } from '@/shared/lib/i18n';
import type { ResourcePrompt, ResourceTask } from '../../model/tools';
import { groupRuleSummary } from './preview';

export class GroupRulesEditor {
  @observableRef accessor rules: Rule[] = [];
  @observableRef accessor roles: GroupRole[] = [];
  @observableRef accessor original: Rule | undefined;
  @observableRef accessor draft: Rule | undefined;
  @observable accessor ready = false;
  @observable accessor unavailable = false;
  @observable accessor search = '';
  @observable accessor status: MessageKey | undefined;
  @observable accessor warning: MessageKey | undefined;

  constructor(
    private scope: ToolScope,
    private run: (
      kind: ResourceTask,
      task: () => Promise<void>,
    ) => Promise<void>,
    private ask: (prompt: ResourcePrompt) => void,
    private clearError: () => void,
  ) {}
  @computed get visible() {
    const search = this.search.trim().toLowerCase();
    return search
      ? this.rules.filter((rule) => rule.name.toLowerCase().includes(search))
      : this.rules;
  }
  @computed get edited() {
    if (!this.draft) return false;
    const original = this.original ?? newGroupRule();
    return (
      this.draft.name !== original.name ||
      !samePermissions(this.draft, original)
    );
  }
  @computed get invalid(): MessageKey | undefined {
    const draft = this.draft;
    if (!draft) return undefined;
    if (!validBranchRuleName(draft.name)) return 'groupRules.invalid';
    if (!this.original && this.rules.some((rule) => rule.name === draft.name))
      return 'protection.duplicate';
    if (
      draft.unprotect_access_levels !== undefined &&
      (!mayRemoveProtection(draft) ||
        (!draft.unprotect_access_levels.length &&
          this.original?.unprotect_access_levels?.length !== 0))
    )
      return 'groupRules.retained';
    return undefined;
  }
  @computed get readyToSave() {
    return this.ready && !!this.draft && this.edited && !this.invalid;
  }
  @actionBound filter(text: string) {
    this.search = text;
  }
  @actionBound refresh() {
    if (this.draft) return;
    this.status = this.warning = undefined;
    this.ready = this.unavailable = false;
    return this.run('read', async () => {
      let rows: Rule[];
      try {
        rows = await listGroupRules(this.scope);
      } catch (error) {
        this.scope.signal.throwIfAborted();
        if (
          error instanceof GitLabApiError &&
          [403, 404].includes(error.status)
        ) {
          runInAction(() => {
            this.unavailable = true;
          });
          return;
        }
        throw error;
      }
      const roles = await groupRoles(this.scope);
      this.scope.signal.throwIfAborted();
      runInAction(() => {
        this.rules = rows;
        this.roles = roles;
        this.ready = true;
      });
    });
  }
  editable(rule: Rule) {
    return (
      this.ready &&
      this.rules.includes(rule) &&
      editableGroupRule(rule, this.roles)
    );
  }
  @actionBound edit(original?: Rule) {
    if (!this.ready || this.draft || (original && !this.editable(original)))
      return;
    this.clearError();
    this.status = this.warning = undefined;
    this.original = original;
    this.draft = original ? { ...original } : newGroupRule();
  }
  @actionBound back() {
    this.clearError();
    this.original = this.draft = undefined;
  }
  @actionBound cancel() {
    if (!this.edited) return this.back();
    this.ask({
      title: t('management.discardTitle'),
      message: t('management.discardHint'),
      label: t('management.discard'),
      danger: true,
      run: this.back,
    });
  }
  @actionBound name(text: string) {
    if (this.draft && !this.original)
      this.draft = { ...this.draft, name: text };
  }
  @actionBound flag(
    field: 'allow_force_push' | 'code_owner_approval_required',
    value: boolean,
  ) {
    if (this.draft && typeof this.draft[field] === 'boolean')
      this.draft = { ...this.draft, [field]: value };
  }
  @actionBound grant(field: Field, item: Access) {
    const levels = this.draft?.[field];
    if (!this.draft || !levels) return;
    const next =
      accessKey(item) === 'role-0'
        ? [item]
        : toggle(levels, item, field === 'unprotect_access_levels');
    this.draft = { ...this.draft, [field]: next };
  }
  @actionBound propose(remove?: Rule) {
    if (remove ? this.draft || !this.editable(remove) : !this.readyToSave)
      return;
    const original = remove ?? this.original;
    const draft = remove ? undefined : this.draft;
    const name = original?.name ?? draft!.name;
    const path = this.scope.resource.fullPath;
    const review = reviewPattern(name, this.rules, []);
    const change = { draft, original, roles: this.roles, review };
    this.ask({
      title: remove
        ? t('groupRules.delete', { name })
        : `${t('groupRules.review', { path })} · ${name}`,
      message: groupRuleSummary(change, path),
      label: t(remove ? 'protection.delete' : 'protection.apply'),
      danger:
        !!remove || !!(draft?.allow_force_push && !original?.allow_force_push),
      run: () => void this.save(change),
    });
  }

  private save(change: RuleChange) {
    if (!this.ready || change.draft !== this.draft) return;
    return this.run('write', async () => {
      let sent = false;
      try {
        await applyGroupRule(this.scope, change, () => {
          sent = true;
        });
        const rules = await listGroupRules(this.scope);
        this.scope.signal.throwIfAborted();
        runInAction(() => {
          this.rules = rules;
          this.status = this.warning = undefined;
          this.search = '';
          this.back();
          if (verifiedGroupRule(rules, change))
            this.status = change.draft
              ? 'management.saved'
              : 'groupRules.removed';
          else this.warning = 'protection.mismatch';
        });
      } catch {
        this.scope.signal.throwIfAborted();
        runInAction(() => {
          this.ready = false;
          this.status = undefined;
          this.warning = sent ? 'groupRules.unverified' : 'groupRules.changed';
          if (sent) this.back();
        });
      }
    });
  }
}
