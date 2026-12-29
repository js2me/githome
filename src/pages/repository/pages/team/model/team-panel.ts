import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { normalizeGitlabBaseUrl } from '@/shared/api/gitlab/client';
import { getLocale, type MessageKey } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { MemberDialogAction } from './member-dialog';
import {
  entryAccess,
  entryName,
  type TeamEntry,
  type TeamScope,
  teamEntries,
} from './team';
import { loadTeam, type TeamData } from './team-data';

export const filters = ['all', 'direct', 'indirect', 'invitation'] as const;
type Filter = (typeof filters)[number];
export const filterLabel: Record<Filter, MessageKey> = {
  all: 'team.members',
  direct: 'team.direct',
  indirect: 'team.indirect',
  invitation: 'team.invitations',
};

export class TeamPanelVM extends VM<{ scope: TeamScope }> {
  @observableRef accessor data: TeamData | undefined;
  @observable accessor loading = true;
  @observable accessor filter: Filter = 'all';
  @observable accessor query = '';
  @observable accessor role = '';
  @observable accessor sort: 'name' | 'role' = 'name';
  @observableRef accessor dialogAction: MemberDialogAction | undefined;
  @observable accessor message: MessageKey | undefined;

  protected override willMount() {
    void this.reload();
  }

  @actionBound
  async reload() {
    const signal = this.unmountSignal;
    this.loading = true;
    const data = await loadTeam(this.payload.scope, signal);
    if (!signal.aborted)
      runInAction(() => {
        this.data = data;
        this.loading = false;
      });
  }

  @computed get direct() {
    return this.data?.direct.data ?? [];
  }
  @computed get access() {
    return this.data?.access ?? 0;
  }

  @computed get list(): TeamEntry[] {
    if (this.filter === 'invitation')
      return (this.data?.invitations.data ?? []).map((invitation) => ({
        kind: 'invitation',
        invitation,
      }));
    return teamEntries(
      this.direct,
      this.data?.effective.data ?? [],
      this.data?.groupMemberships,
    ).filter((entry) => this.filter === 'all' || entry.kind === this.filter);
  }

  @computed get visible() {
    const locale = getLocale();
    const term = this.query.trim().replace(/^@/, '').toLocaleLowerCase(locale);
    const collator = new Intl.Collator(locale, {
      sensitivity: 'base',
      numeric: true,
    });
    return this.list
      .filter(
        (entry) =>
          (!this.role ||
            entryAccess(entry).access_level === Number(this.role)) &&
          (!term ||
            entryName(entry).toLocaleLowerCase(locale).includes(term) ||
            (entry.kind !== 'invitation' &&
              entry.member.username.toLocaleLowerCase(locale).includes(term))),
      )
      .sort(
        (a, b) =>
          (this.sort === 'role'
            ? entryAccess(b).access_level - entryAccess(a).access_level
            : 0) || collator.compare(entryName(a), entryName(b)),
      );
  }

  @computed get roles() {
    return [
      ...new Set([
        ...this.list.map((entry) => entryAccess(entry).access_level),
        ...(this.role ? [Number(this.role)] : []),
      ]),
    ].sort((a, b) => a - b);
  }

  @computed get error() {
    const { data, filter } = this;
    const errors =
      filter === 'invitation'
        ? [data?.invitations.error]
        : [
            data?.project?.error,
            data?.userError,
            data?.direct.error,
            filter !== 'direct' ? data?.effective.error : null,
          ];
    return errors.find((item) => item != null);
  }

  @computed get upstreamLink() {
    const projectPath = this.data?.project?.data?.path_with_namespace;
    if (!projectPath) return null;
    const base = normalizeGitlabBaseUrl(
      this.payload.scope.connection.gitlabUrl,
    );
    return `${base}/${projectPath.split('/').map(encodeURIComponent).join('/')}/-/project_members`;
  }

  @actionBound setFilter(filter: Filter) {
    this.filter = filter;
    this.query = '';
    this.role = '';
  }

  @actionBound setQuery(query: string) {
    this.query = query;
  }
  @actionBound setRole(role: string) {
    this.role = role;
  }
  @actionBound setSort(sort: string) {
    this.sort = sort === 'role' ? 'role' : 'name';
  }
  @actionBound openDialog(action: MemberDialogAction) {
    this.dialogAction = action;
  }
  @actionBound closeDialog() {
    this.dialogAction = undefined;
  }

  @actionBound saved(message: MessageKey) {
    this.closeDialog();
    this.message = message;
    if (message === 'team.invitationSent') this.setFilter('invitation');
    else if (
      message === 'team.memberAdded' ||
      message === 'management.memberAdded'
    )
      this.setFilter('all');
    void this.reload();
  }
}
