import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { normalizeGitlabBaseUrl } from '@/shared/api/gitlab/client';
import type { RequestTarget } from '@/shared/api/gitlab/endpoints/members/access-requests';
import type { AccessRequest } from '@/shared/api/gitlab/endpoints/members/contracts';
import {
  type Link,
  readSharing,
  type Sharing,
} from '@/shared/api/gitlab/endpoints/members/sharing/groups';
import { candidate } from '@/shared/api/gitlab/endpoints/members/sharing/target';
import { getLocale, type MessageKey } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import type { SharingAction } from '../sharing/model/vm';
import type { MemberDialogAction } from './member-dialog';
import {
  entryAccess,
  entryName,
  type TeamEntry,
  type TeamScope,
  teamEntries,
} from './team';
import { loadTeam, type TeamData } from './team-data';

const filters = [
  'all',
  'direct',
  'indirect',
  'groups',
  'invitation',
  'request',
] as const;
type Filter = (typeof filters)[number];
export const filterLabel: Record<Filter, MessageKey> = {
  all: 'team.members',
  direct: 'team.direct',
  indirect: 'team.indirect',
  groups: 'home.groups',
  invitation: 'team.invitations',
  request: 'team.accessRequests',
};

export class TeamPanelVM extends VM<{ scope: TeamScope }> {
  @observableRef accessor data: TeamData | undefined;
  @observable accessor loading = true;
  @observable accessor filter: Filter = 'all';
  @observable accessor query = '';
  @observable accessor role = '';
  @observable accessor sort: 'name' | 'role' = 'name';
  @observableRef accessor dialogAction: MemberDialogAction | undefined;
  @observableRef accessor review:
    | { target: RequestTarget; request: AccessRequest; approve: boolean }
    | undefined;
  @observable accessor message: MessageKey | undefined;
  @observableRef accessor sharing: Sharing | undefined;
  @observableRef accessor operation: SharingAction | undefined;
  @observable accessor sharingError = false;
  private sharingRead?: AbortController;

  protected override willMount() {
    this.unmountSignal.addEventListener(
      'abort',
      () => this.sharingRead?.abort(),
      { once: true },
    );
    void this.reload();
  }

  @actionBound
  async reload() {
    const signal = this.unmountSignal;
    this.loading = true;
    const data = await loadTeam(this.payload.scope, signal, !!this.data);
    if (!signal.aborted)
      runInAction(() => {
        this.data = data;
        if (!this.filters.includes(this.filter)) this.setFilter('all');
        this.loading = false;
        if (this.filter === 'groups') void this.loadSharing();
      });
  }

  @computed get direct() {
    return this.data?.direct.data ?? [];
  }
  @computed get access() {
    return this.data?.access ?? 0;
  }

  @computed get filters() {
    return filters.filter((item) =>
      item === 'request'
        ? !!this.data?.requests
        : item !== 'invitation' || this.access >= 40,
    );
  }

  @computed get list(): TeamEntry[] {
    if (this.filter === 'request' || this.filter === 'groups') return [];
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
  @computed get visibleRequests() {
    const locale = getLocale();
    const term = this.query.trim().replace(/^@/, '').toLocaleLowerCase(locale);
    return (this.data?.requests?.data?.items ?? [])
      .filter(
        (item) =>
          !term ||
          item.name.toLocaleLowerCase(locale).includes(term) ||
          item.username.toLocaleLowerCase(locale).includes(term),
      )
      .sort(
        (left, right) =>
          Date.parse(left.requested_at) - Date.parse(right.requested_at),
      );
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
    if (filter === 'groups') return undefined;
    if (filter === 'request') return data?.requests?.error;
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
    this.sharingRead?.abort();
    this.filter = filter;
    this.query = '';
    this.role = '';
    if (filter === 'groups' && !this.loading) void this.loadSharing();
  }

  @actionBound async loadSharing() {
    this.sharingRead?.abort();
    this.sharingRead = new AbortController();
    const { signal } = this.sharingRead;
    this.sharing = undefined;
    this.sharingError = false;
    const { scope } = this.payload;
    try {
      const result = await readSharing(scope.connection, scope, signal);
      if (!signal.aborted)
        runInAction(() => {
          this.sharing = result;
        });
    } catch {
      if (!signal.aborted)
        runInAction(() => {
          this.sharingError = true;
        });
    }
  }
  @computed get visibleGroups() {
    const locale = getLocale();
    const term = this.query.trim().toLocaleLowerCase(locale);
    return (this.sharing?.links ?? [])
      .filter(
        (group) =>
          !term ||
          [group.path, group.name, String(group.id)].some((value) =>
            value.toLocaleLowerCase(locale).includes(term),
          ),
      )
      .sort((a, b) => a.path.localeCompare(b.path, locale));
  }
  @actionBound share(group?: Link) {
    const { sharing } = this;
    if (
      this.loading ||
      sharing?.access !== 50 ||
      (group && !sharing.links.includes(group))
    )
      return;
    this.message = undefined;
    this.operation = group
      ? { type: 'revoke', sharing, group }
      : { type: 'grant', sharing };
  }
  @actionBound importTeam() {
    const project = this.data?.project?.data;
    if (
      !project ||
      this.access < 40 ||
      this.loading ||
      !('projectId' in this.payload.scope) ||
      project.id !== this.payload.scope.projectId
    )
      return;
    this.message = undefined;
    this.operation = { type: 'import', project: candidate(project) };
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
  @actionBound openReview(request: AccessRequest, approve: boolean) {
    const inbox = this.data?.requests?.data;
    if (this.loading || !inbox?.items.includes(request)) return;
    this.message = undefined;
    this.review = { target: inbox.target, request, approve };
  }
  @actionBound closeDialog() {
    this.operation = undefined;
    this.dialogAction = undefined;
    this.review = undefined;
  }

  @actionBound saved(message?: MessageKey) {
    this.closeDialog();
    this.message = message;
    if (message === 'teamLinks.granted' || message === 'teamLinks.revoked')
      this.query = '';
    if (message === 'team.invitationSent') this.setFilter('invitation');
    else if (
      message === 'team.memberAdded' ||
      message === 'management.memberAdded'
    )
      this.setFilter('all');
    void this.reload();
  }
}
