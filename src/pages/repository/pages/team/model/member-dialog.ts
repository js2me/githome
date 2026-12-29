import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type {
  InviteTarget,
  MemberAccess,
} from '@/shared/api/gitlab/endpoints/members/contracts';
import {
  inviteMember,
  removeMember,
  revokeInvitation,
  updateInvitation,
  updateMember,
} from '@/shared/api/gitlab/endpoints/members/members';
import type { MessageKey } from '@/shared/lib/i18n';
import { VM } from '@/shared/lib/view-models/vm';
import {
  assignableRoles,
  type EditableEntry,
  entryAccess,
  memberDate,
  type TeamScope,
} from './team';

export type MemberDialogAction =
  | { type: 'invite' }
  | { type: 'edit' | 'remove'; entry: EditableEntry };

interface DialogProps {
  scope: TeamScope;
  action: MemberDialogAction;
  access: number;
  excluded: number[];
  onClose: () => void;
  onSuccess: (message: MessageKey) => void;
}

export class MemberDialogVM extends VM<DialogProps> {
  readonly entry =
    this.payload.action.type === 'invite' ? null : this.payload.action.entry;
  readonly removal = this.payload.action.type === 'remove';
  readonly invitation = this.entry?.kind === 'invitation';
  private readonly existing = this.entry && entryAccess(this.entry);
  @observable accessor role = this.existing?.access_level ?? 30;
  @observable accessor expiration = memberDate(this.existing?.expires_at);
  @observableRef accessor target: InviteTarget | null = null;
  @observable accessor unassign = false;
  @observableRef accessor error: unknown;
  @observable accessor pending = false;

  @computed get roles() {
    const options =
      'groupId' in this.payload.scope
        ? [5, ...assignableRoles]
        : assignableRoles;
    const roles = options.filter((level) => level <= this.payload.access);
    return roles.includes(this.role) ? roles : [this.role, ...roles];
  }

  get title(): MessageKey {
    if (this.removal) return this.invitation ? 'team.revoke' : 'team.remove';
    return this.entry ? 'team.edit' : 'team.invite';
  }

  readonly bindDialog = (node: HTMLDialogElement | null) => {
    if (node && !node.open) node.showModal();
  };

  @actionBound setRole(role: number) {
    this.role = role;
  }
  @actionBound setExpiration(date: string) {
    this.expiration = date;
  }
  @actionBound setTarget(target: InviteTarget | null) {
    this.target = target;
  }
  @actionBound setUnassign(value: boolean) {
    this.unassign = value;
  }

  @actionBound async submit() {
    if (this.pending || (!this.entry && !this.target)) return;
    this.pending = true;
    this.error = undefined;
    const signal = this.unmountSignal;
    try {
      const message = await this.mutate(signal);
      if (!signal.aborted && message) this.payload.onSuccess(message);
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = error;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.pending = false;
        });
    }
  }

  private async mutate(signal: AbortSignal): Promise<MessageKey | undefined> {
    const { scope } = this.payload;
    const { connection } = scope;
    const { entry, target } = this;
    const grant: MemberAccess = {
      access_level: this.role,
      expires_at: this.expiration || null,
    };
    if (!entry && target) {
      const result = await inviteMember(
        connection,
        scope,
        target,
        grant,
        signal,
      );
      if (result === 'queued') return 'team.approvalQueued';
      return 'email' in target
        ? 'team.invitationSent'
        : 'groupId' in scope
          ? 'management.memberAdded'
          : 'team.memberAdded';
    }
    if (entry?.kind === 'direct') {
      if (this.removal) {
        await removeMember(
          connection,
          scope,
          entry.member.id,
          this.unassign,
          signal,
        );
        return 'team.memberRemoved';
      }
      const result = await updateMember(
        connection,
        scope,
        entry.member.id,
        grant,
        signal,
      );
      return result.id == null ? 'team.approvalQueued' : 'team.accessUpdated';
    }
    if (entry?.kind === 'invitation') {
      const email = entry.invitation.invite_email;
      if (this.removal) {
        await revokeInvitation(connection, scope, email, signal);
        return 'team.invitationRevoked';
      }
      await updateInvitation(connection, scope, email, grant, signal);
      return 'team.accessUpdated';
    }
  }
}
