import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type {
  GitLabProjectDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import { getMembers } from '@/shared/api/gitlab/endpoints/members/members';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import {
  listPushKeys,
  type ProtectionFeatures,
  type PushKey,
  protectionFeatures,
} from '@/shared/api/gitlab/endpoints/protection/options';
import {
  type Access,
  listRuleBranches,
  listRules,
  type Rule,
  type Scope,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import {
  createProjectBranchSuggestionsQuery,
  refreshRepository,
} from '@/shared/api/gitlab/queries/repository';
import {
  type PatternReview,
  reviewPattern,
  validPattern,
} from '@/shared/lib/gitlab/protection/patterns';
import {
  accessKey,
  availableBranches,
  type Field,
  samePermissions,
  toggle,
  validUnprotect,
} from '@/shared/lib/gitlab/protection/rules';
import { t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { RepositoryPageVM } from '../../../model/vm';
import {
  canManage,
  canUnprotect,
  editableFeatures,
  emptyRule,
} from './authorization';
import { ChangedImpact, type Modification, verified, writeRule } from './write';

export type AccessTab = 'members' | 'roles' | 'keys';

export class SettingsVM extends VM<{ scope: Scope }, RepositoryPageVM> {
  @observableRef accessor project: GitLabProjectDC | undefined;
  @observableRef accessor rules: Rule[] = [];
  @observableRef accessor users: GitLabUserDC[] = [];
  @observableRef accessor draft: Rule | undefined;
  @observableRef accessor original: Rule | undefined;
  @observableRef accessor pending: Modification | undefined;
  @observableRef accessor features: ProtectionFeatures = {};
  @observableRef accessor keys: PushKey[] | undefined;
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor picker: Field | 'branch' | null = null;
  @observable accessor tab: AccessTab = 'members';
  @observable accessor search = '';
  @observable accessor ruleQuery = '';
  @observable accessor source = '';
  @actionBound setRuleQuery(value: string) {
    this.ruleQuery = value;
  }
  @actionBound setSource(value: string) {
    this.source = value;
  }
  @computed get visibleRules() {
    const query = this.ruleQuery.trim().toLowerCase();
    return this.rules.filter(
      (rule) =>
        (!this.source ||
          Boolean(rule.inherited) === (this.source === 'group')) &&
        rule.name.toLowerCase().includes(query),
    );
  }
  @actionBound closePicker() {
    this.picker = null;
    this.search = '';
    this.tab = 'members';
  }
  @actionBound togglePicker(field: Field | 'branch') {
    const open = this.picker !== field;
    this.closePicker();
    if (open) {
      this.picker = field;
      if (!this.features.members) this.tab = 'roles';
    }
  }
  @actionBound setTab(tab: AccessTab) {
    this.search = '';
    this.tab = tab;
  }
  focusInput = (input: HTMLInputElement | null) =>
    input?.focus({ preventScroll: true });
  @computed get patternError() {
    if (!this.search.includes('*')) return undefined;
    if (!validPattern(this.search)) return t('protection.badPattern');
    if (this.rules.some((r) => r.name === this.search))
      return t('protection.duplicate');
    return undefined;
  }
  @actionBound chooseBranch(name: string) {
    if (
      name.includes('*')
        ? name !== this.search || this.patternError
        : !this.choices.includes(name)
    )
      return;
    this.change({ name });
    this.closePicker();
  }
  readonly branches = createProjectBranchSuggestionsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    queryOptions: { staleTime: 0, retry: false },
    params: () =>
      this.draft && (!this.original || this.draft.name.includes('*'))
        ? { projectId: this.payload.scope.projectId, search: '' }
        : false,
  });
  @computed get preview(): PatternReview | undefined {
    const name = this.draft?.name;
    if (!name) return undefined;
    if (name.includes('*') && (this.branches.error || !this.branches.data))
      return undefined;
    return reviewPattern(name, this.rules, this.branches.data ?? []);
  }
  @computed get canEdit() {
    return canManage(this.project);
  }
  @computed get showUnprotect() {
    return this.rules.some((r) => Array.isArray(r.unprotect_access_levels));
  }
  @computed get choices() {
    return availableBranches(
      this.branches.data ?? [],
      this.rules,
      this.picker === 'branch' ? this.search : '',
    );
  }
  @computed get groups() {
    return this.project?.shared_with_groups ?? [];
  }
  @computed get names() {
    return new Map(this.users.map((user) => [user.id, `@${user.username}`]));
  }
  describe = (a: Access): string => {
    if (a.user_id)
      return (
        this.names.get(a.user_id) ??
        a.access_level_description ??
        `#${a.user_id}`
      );
    if (a.group_id) {
      const group = this.groups.find((g) => g.group_id === a.group_id);
      return (
        group?.group_full_path ??
        group?.group_name ??
        a.access_level_description ??
        `#${a.group_id}`
      );
    }
    if (a.deploy_key_id) {
      const key = this.keys?.find((key) => key.id === a.deploy_key_id);
      const title = key?.title || a.access_level_description;
      return [t('protection.key'), title, `#${a.deploy_key_id}`]
        .filter(Boolean)
        .join(' · ');
    }
    if (a.member_role_id)
      return (
        a.member_role_name ||
        a.access_level_description ||
        t('protection.customRole', { id: a.member_role_id })
      );
    if (accessKey(a) === 'role-0') return t('protection.none');
    if (accessKey(a) === 'role-40') return `${t('team.maintainer')}+`;
    if (accessKey(a) === 'role-30') return `${t('team.developer')}+`;
    if (accessKey(a) === 'role-60') return t('protection.admin');
    return a.access_level_description || t('protection.hidden');
  };

  protected override willMount() {
    void this.reload();
  }
  private async request(work: () => Promise<void>) {
    if (this.busy) return;
    runInAction(() => {
      this.busy = true;
      this.error = '';
    });
    try {
      await work();
    } catch (e) {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.error = e instanceof Error ? e.message : String(e);
        });
    } finally {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.busy = false;
        });
    }
  }
  private async fetchSettings() {
    const scope = this.payload.scope;
    const [project, rules] = await Promise.all([
      getProject(
        scope.connection,
        scope.projectId,
        this.unmountSignal,
        'no-store',
      ),
      listRules(scope, this.unmountSignal),
    ]);
    this.unmountSignal.throwIfAborted();
    if (project.id !== scope.projectId)
      throw new Error(t('protection.changed'));
    runInAction(() => {
      this.project = project;
      this.rules = rules;
    });
    return rules;
  }
  @actionBound reload() {
    return this.request(async () => {
      await this.fetchSettings();
    });
  }
  @actionBound edit(rule?: Rule) {
    const project = this.project;
    if (
      !project ||
      !this.canEdit ||
      rule?.inherited ||
      this.pending ||
      this.draft
    )
      return;
    return this.request(async () => {
      const scope = this.payload.scope;
      const signal = this.unmountSignal;
      if (
        rule &&
        !(await canUnprotect(
          scope,
          project,
          rule.unprotect_access_levels,
          signal,
        ))
      )
        throw new Error(t('protection.lockout'));
      const [members, license, keys] = await Promise.all([
        getMembers(
          scope.connection,
          { projectId: scope.projectId },
          false,
          signal,
        ),
        protectionFeatures(scope, project.path_with_namespace, signal),
        listPushKeys(scope, signal).catch(() => undefined),
      ]);
      signal.throwIfAborted();
      runInAction(() => {
        this.users = members.filter((m) => m.access_level >= 30);
        this.keys = keys;
        this.features = editableFeatures(license, this.rules, rule);
        this.closePicker();
        this.original = rule;
        this.draft = rule ?? emptyRule(this.features);
      });
    });
  }
  @actionBound cancel() {
    this.closePicker();
    this.pending = undefined;
    this.draft = undefined;
    this.original = undefined;
    this.error = '';
  }
  @actionBound filter(search: string) {
    this.search = search;
  }
  @actionBound change(values: Partial<Rule>) {
    if (this.draft && !this.busy && !this.pending) {
      this.draft = { ...this.draft, ...values };
      this.error = '';
    }
  }
  @actionBound toggle(field: Field, level: Access) {
    const levels = this.draft?.[field];
    if (
      !levels ||
      (field === 'unprotect_access_levels' && !this.features.unprotect)
    )
      return;
    if (
      level.deploy_key_id &&
      (field !== 'push_access_levels' ||
        !this.keys?.some((key) => key.id === level.deploy_key_id))
    )
      return;
    if (!this.features.members && (level.user_id || level.group_id)) return;
    this.change({
      [field]: toggle(levels, level, field === 'unprotect_access_levels'),
    });
  }
  @computed get missingUnprotect() {
    return !!this.draft && !validUnprotect(this.draft, this.original);
  }
  @computed get valid() {
    if (!this.draft || this.busy || this.missingUnprotect || !this.canEdit)
      return false;
    if (
      !this.preview ||
      (this.draft.name.includes('*') && this.branches.isFetching)
    )
      return false;
    if (this.original) return !samePermissions(this.original, this.draft);
    return (
      !this.branches.error &&
      (validPattern(this.draft.name) ||
        (this.branches.data ?? []).some((b) => b.name === this.draft?.name)) &&
      !this.rules.some((r) => r.name === this.draft?.name)
    );
  }
  @actionBound save() {
    const { draft, original, preview } = this;
    if (!draft || !preview || !this.valid || this.pending) return;
    this.closePicker();
    this.pending = { original, draft, review: preview };
  }
  @actionBound remove(rule: Rule) {
    if (
      this.busy ||
      !this.canEdit ||
      rule.inherited ||
      this.pending ||
      this.draft
    )
      return;
    if (!rule.name.includes('*')) {
      this.pending = {
        original: rule,
        review: reviewPattern(rule.name, this.rules, []),
      };
      return;
    }
    return this.request(async () => {
      const branches = await listRuleBranches(
        this.payload.scope,
        this.unmountSignal,
      );
      this.unmountSignal.throwIfAborted();
      runInAction(() => {
        this.pending = {
          original: rule,
          review: reviewPattern(rule.name, this.rules, branches),
        };
      });
    });
  }
  @actionBound dismiss() {
    this.pending = undefined;
  }
  @actionBound confirm() {
    const change = this.pending;
    this.dismiss();
    if (!change || !this.canEdit || this.busy || change.original?.inherited)
      return;
    if (change.draft && (change.draft !== this.draft || !this.valid)) return;
    return this.request(async () => {
      await writeRule(
        this.payload.scope,
        change,
        this.keys,
        this.unmountSignal,
      ).catch(async (error) => {
        this.unmountSignal.throwIfAborted();
        if (error instanceof ChangedImpact) {
          runInAction(() => {
            this.rules = error.rules;
          });
          if (change.draft?.name.includes('*')) await this.branches.refetch();
        }
        throw error;
      });
      this.unmountSignal.throwIfAborted();
      const { connection, projectId } = this.payload.scope;
      refreshRepository(connection, projectId);
      this.cancel();
      runInAction(() => {
        if (!change.original) {
          this.ruleQuery = '';
          this.source = '';
        }
        this.rules = [];
        this.project = undefined;
      });
      const rules = await this.fetchSettings().catch(() => {
        throw new Error(t('protection.verifyFailed'));
      });
      if (!verified(rules, change)) throw new Error(t('protection.mismatch'));
    });
  }
}
