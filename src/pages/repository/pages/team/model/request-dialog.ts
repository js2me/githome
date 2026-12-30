import { actionBound, observable, runInAction } from '@xmob/core';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import {
  mayApprove,
  type RequestTarget,
  requestRoles,
  reviewAccessRequest,
} from '@/shared/api/gitlab/endpoints/members/access-requests';
import type { AccessRequest } from '@/shared/api/gitlab/endpoints/members/contracts';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { TeamMutationVM } from './team-mutation';

export class RequestDialogVM extends TeamMutationVM<{
  connection: GitLabConnection;
  target: RequestTarget;
  request: AccessRequest;
  approve: boolean;
  onClose: () => void;
  onDone: (message: MessageKey) => void;
}> {
  @observable accessor role = 0;
  @observable accessor error: MessageKey | undefined;
  readonly roles = requestRoles(this.payload.target);

  get canSubmit() {
    return (
      !this.pending &&
      (!this.payload.approve ||
        (mayApprove(this.payload.request) && this.roles.includes(this.role)))
    );
  }

  @actionBound setRole(role: number) {
    if (this.pending) return;
    this.role = role;
    this.error = undefined;
  }
  @actionBound async submit() {
    if (!this.canSubmit) return;
    const { connection, target, request, approve, onDone } = this.payload;
    const signal = this.unmountSignal;
    this.pending = true;
    this.error = undefined;
    try {
      await reviewAccessRequest(
        connection,
        target,
        request,
        approve ? { type: 'approve', role: this.role } : { type: 'deny' },
        signal,
      );
      if (!signal.aborted)
        onDone(approve ? 'team.requestApproved' : 'team.requestDenied');
    } catch (error) {
      if (signal.aborted) return;
      if (
        (error instanceof LocalizedError &&
          error.key === 'team.requestChanged') ||
        (error instanceof GitLabApiError &&
          [401, 403, 404, 409].includes(error.status))
      ) {
        onDone('team.requestChanged');
        return;
      }
      runInAction(() => {
        this.error =
          approve &&
          error instanceof GitLabApiError &&
          [400, 422].includes(error.status)
            ? 'team.requestRoleUnavailable'
            : 'team.requestFailed';
      });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.pending = false;
        });
    }
  }
}
