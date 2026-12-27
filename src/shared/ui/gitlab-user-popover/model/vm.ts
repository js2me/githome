import { actionBound, observable } from '@xmob/core';
import type { JSX } from 'solid-js';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import type { parseUserReference } from '@/shared/lib/navigation/user-profile';
import { VM } from '@/shared/lib/view-models/vm';

interface UserPopoverPayload
  extends Omit<JSX.HTMLAttributes<HTMLElement>, 'onClick'> {
  className?: string;
  onClick?: JSX.EventHandler<HTMLElement, MouseEvent>;
  target: NonNullable<ReturnType<typeof parseUserReference>>;
  connection: GitLabConnection;
}
export class UserPopoverVM extends VM<UserPopoverPayload> {
  @observable
  accessor open = false;
  @actionBound
  toggle() {
    this.open = !this.open;
  }
  @actionBound
  close() {
    this.open = false;
  }
}
