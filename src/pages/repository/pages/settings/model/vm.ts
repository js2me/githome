import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from 'mobx';
import type {
  GitLabProjectDC,
  GitLabUserDC,
} from '@/shared/api/gitlab/data-contracts';
import { getProjectMembers } from '@/shared/api/gitlab/endpoints/members/members';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import {
  type Access,
  checkBranch,
  createRule,
  deleteRule,
  listRules,
  type Rule,
  type Scope,
  updateRule,
} from '@/shared/api/gitlab/endpoints/protection/rules';
import { createProjectBranchSuggestionsQuery } from '@/shared/api/gitlab/queries/repository';
import { t } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import {
  accessKey,
  availableBranches,
  type Field,
  ruleBody,
  samePermissions,
  toggle,
} from './rules';

export class SettingsVM extends VM<{ scope: Scope }> {
  @observableRef accessor project: GitLabProjectDC | undefined;
  @observableRef accessor rules: Rule[] = [];
  @observableRef accessor users: GitLabUserDC[] = [];
  @observableRef accessor draft: Rule | undefined;
  @observableRef accessor original: Rule | undefined;
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor search = '';
  @observableRef accessor userSearch: Record<Field, string> = {
    merge_access_levels: '',
    push_access_levels: '',
  };
  @actionBound setUserSearch(field: Field, value: string) {
    this.userSearch = { ...this.userSearch, [field]: value };
  }
  readonly branches = createProjectBranchSuggestionsQuery({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    queryOptions: { staleTime: 0, retry: false },
    params: () =>
      this.draft && !this.original
        ? { projectId: this.payload.scope.projectId, search: '' }
        : false,
  });
  @computed get canEdit() {
    const permissions = this.project?.permissions;
    return (
      Math.max(
        permissions?.project_access?.access_level ?? 0,
        permissions?.group_access?.access_level ?? 0,
      ) >= 40
    );
  }
  @computed get choices() {
    return availableBranches(this.branches.data ?? [], this.rules, this.search);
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
    if (accessKey(a) === 'role-0') return t('protection.none');
    if (accessKey(a) === 'role-40') return `${t('team.maintainer')}+`;
    if (accessKey(a) === 'role-30') return `${t('team.developer')}+`;
    return a.access_level_description ?? accessKey(a);
  };
  summary = (levels: Access[]) =>
    levels.map(this.describe).join(', ') || t('protection.unset');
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
      getProject(scope.connection, scope.projectId, this.unmountSignal),
      listRules(scope, this.unmountSignal),
    ]);
    this.unmountSignal.throwIfAborted();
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
    if (!this.canEdit || rule?.inherited) return;
    return this.request(async () => {
      const { connection, projectId } = this.payload.scope;
      const members = await getProjectMembers(
        connection,
        projectId,
        false,
        this.unmountSignal,
      );
      this.unmountSignal.throwIfAborted();
      runInAction(() => {
        this.users = members.filter((m) => m.access_level >= 30);
        this.userSearch = { merge_access_levels: '', push_access_levels: '' };
        this.original = rule;
        this.search = '';
        this.draft = rule ?? {
          name: '',
          merge_access_levels: [{ access_level: 0 }],
          push_access_levels: [{ access_level: 0 }],
          allow_force_push: false,
        };
      });
    });
  }
  @actionBound cancel() {
    this.draft = undefined;
    this.original = undefined;
    this.error = '';
  }
  @actionBound filter(search: string) {
    this.search = search;
    if (this.draft && !this.choices.includes(this.draft.name))
      this.change({ name: '' });
  }
  @actionBound change(values: Partial<Rule>) {
    if (this.draft) this.draft = { ...this.draft, ...values };
  }
  @actionBound toggle(field: Field, level: Access) {
    if (this.draft) this.change({ [field]: toggle(this.draft[field], level) });
  }
  @computed get valid() {
    if (!this.draft || this.busy) return false;
    if (this.original) return !samePermissions(this.original, this.draft);
    return !this.branches.error && this.choices.includes(this.draft.name);
  }
  @actionBound save() {
    const { draft, original } = this;
    if (!draft || !this.valid) return;
    return this.modify(original, draft);
  }
  @actionBound remove(rule: Rule) {
    if (window.confirm(t('protection.confirm', { name: rule.name })))
      return this.modify(rule);
  }
  private modify(original?: Rule, draft?: Rule) {
    if (!this.canEdit || original?.inherited) return;
    return this.request(async () => {
      const scope = this.payload.scope,
        signal = this.unmountSignal;
      if (original) {
        const latest = (await listRules(scope, signal)).find(
          (r) => r.name === original.name,
        );
        if (!latest || latest.inherited || !samePermissions(latest, original))
          throw new Error(t('protection.changed'));
        if (draft)
          await updateRule(
            scope,
            original.name,
            ruleBody(draft, latest),
            signal,
          );
        else await deleteRule(scope, original.name, signal);
      } else if (draft) {
        const branch = await checkBranch(scope, draft.name, signal);
        if (branch.name !== draft.name)
          throw new Error(t('protection.changed'));
        await createRule(scope, ruleBody(draft), signal);
      }
      this.cancel();
      runInAction(() => {
        this.rules = [];
        this.project = undefined;
      });
      const rules = await this.fetchSettings();
      if (
        draft &&
        !rules.some((r) => r.name === draft.name && samePermissions(r, draft))
      )
        throw new Error(t('protection.mismatch'));
    });
  }
}
