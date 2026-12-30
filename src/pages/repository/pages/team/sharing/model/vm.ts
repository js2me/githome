import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { requestRoles } from '@/shared/api/gitlab/endpoints/members/access-requests';
import {
  changeSharing,
  findGroups,
  futureDate,
  type Link,
  type Sharing,
} from '@/shared/api/gitlab/endpoints/members/sharing/groups';
import {
  findProjects,
  type ImportResult,
  importTeam,
  type Preview,
  previewImport,
} from '@/shared/api/gitlab/endpoints/members/sharing/import';
import type { Candidate } from '@/shared/api/gitlab/endpoints/members/sharing/target';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { TeamMutationVM } from '../../model/team-mutation';

export type SharingAction =
  | { type: 'grant'; sharing: Sharing }
  | { type: 'revoke'; sharing: Sharing; group: Link }
  | { type: 'import'; project: Candidate };

interface Props {
  connection: GitLabConnection;
  operation: SharingAction;
  onClose: () => void;
  onRefresh: (message?: MessageKey) => void;
}

function message(error: unknown): MessageKey {
  if (error instanceof LocalizedError && error.key.startsWith('teamLinks.'))
    return error.key;
  if (error instanceof GitLabApiError && [401, 403].includes(error.status))
    return 'teamLinks.denied';
  if (error instanceof GitLabApiError && error.status === 404)
    return 'teamLinks.changed';
  return 'team.requestFailed';
}

export class SharingDialogVM extends TeamMutationVM<Props> {
  readonly operation = this.payload.operation;
  readonly destination =
    this.operation.type === 'import'
      ? this.operation.project
      : this.operation.sharing.item;
  readonly roles =
    this.operation.type === 'grant' ? requestRoles(this.operation.sharing) : [];
  @observable accessor search = '';
  @observableRef accessor matches: Candidate[] | undefined;
  @observableRef accessor selected: Candidate | undefined =
    this.operation.type === 'revoke' ? this.operation.group : undefined;
  @observableRef accessor preview: Preview | undefined;
  @observableRef accessor result: ImportResult | undefined;
  @observable accessor role = 0;
  @observable accessor expires = '';
  @observable accessor error: MessageKey | undefined;
  private controller?: AbortController;
  private timer?: number;

  protected override willMount() {
    super.willMount();
    this.unmountSignal.addEventListener('abort', () => this.cancelLookup(), {
      once: true,
    });
  }

  get title(): MessageKey {
    switch (this.operation.type) {
      case 'grant':
        return 'teamLinks.invite';
      case 'revoke':
        return 'teamLinks.revoke';
      default:
        return 'teamLinks.import';
    }
  }
  get blocked() {
    return (
      this.error === 'teamLinks.changed' ||
      this.error === 'teamLinks.denied' ||
      this.error === 'teamLinks.uncertain'
    );
  }
  get invalidDate() {
    return !!this.expires && !futureDate(this.expires);
  }
  @computed get canSubmit() {
    if (this.pending || this.blocked || !this.selected || this.result)
      return false;
    if (this.operation.type === 'import') return !!this.preview?.members.length;
    return (
      this.operation.type === 'revoke' ||
      (this.roles.includes(this.role) && !this.invalidDate)
    );
  }

  private cancelLookup() {
    window.clearTimeout(this.timer);
    this.controller?.abort();
  }
  @actionBound lookup(value: string) {
    if (
      this.pending ||
      this.blocked ||
      this.result ||
      this.operation.type === 'revoke'
    )
      return;
    this.cancelLookup();
    this.search = value;
    this.selected = undefined;
    this.preview = undefined;
    this.matches = undefined;
    this.error = undefined;
    this.role = 0;
    this.expires = '';
    const term = value.trim();
    if (!term) return;
    const { operation } = this;
    const { connection } = this.payload;
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.timer = window.setTimeout(async () => {
      try {
        const matches =
          operation.type === 'grant'
            ? await findGroups(connection, operation.sharing, term, signal)
            : await findProjects(
                connection,
                operation.project.id,
                term,
                signal,
              );
        if (!signal.aborted)
          runInAction(() => {
            this.matches = matches;
          });
      } catch (error) {
        if (!signal.aborted)
          runInAction(() => {
            this.error = message(error);
          });
      }
    }, 320);
  }

  @actionBound async select(item: Candidate) {
    if (this.pending || this.selected || !this.matches?.includes(item)) return;
    this.cancelLookup();
    this.error = undefined;
    this.selected = item;
    const { operation } = this;
    if (operation.type !== 'import') return;
    this.controller = new AbortController();
    const { signal } = this.controller;
    try {
      const preview = await previewImport(
        this.payload.connection,
        item,
        operation.project,
        signal,
      );
      if (!signal.aborted)
        runInAction(() => {
          this.preview = preview;
        });
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = message(error);
        });
    }
  }

  @actionBound setRole(value: number) {
    if (!this.pending && !this.blocked) this.role = value;
  }
  @actionBound setExpiration(value: string) {
    if (!this.pending && !this.blocked) this.expires = value;
  }
  @actionBound close() {
    if (this.pending) return;
    if (this.result || this.blocked) this.payload.onRefresh();
    else this.payload.onClose();
  }

  @actionBound async submit() {
    if (!this.canSubmit || !this.selected) return;
    this.pending = true;
    this.error = undefined;
    const { operation, selected } = this;
    const { connection, onRefresh } = this.payload;
    const signal = this.unmountSignal;
    try {
      if (operation.type === 'import') {
        if (!this.preview) return;
        const result = await importTeam(connection, this.preview, signal);
        if (signal.aborted) return;
        if (!result.failures.length) onRefresh('teamLinks.imported');
        else
          runInAction(() => {
            this.result = result;
          });
        return;
      }
      await changeSharing(
        connection,
        operation.sharing,
        operation.type === 'grant'
          ? {
              type: 'grant',
              group: selected,
              level: this.role,
              expires: this.expires,
            }
          : { type: 'revoke', group: operation.group },
        signal,
      );
      if (!signal.aborted)
        onRefresh(
          operation.type === 'grant'
            ? 'teamLinks.granted'
            : 'teamLinks.revoked',
        );
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = message(error);
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.pending = false;
        });
    }
  }
}
