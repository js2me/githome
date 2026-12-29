import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import type { GitLabUserDC } from '@/shared/api/gitlab/data-contracts';
import type { InviteTarget } from '@/shared/api/gitlab/endpoints/members/contracts';
import { findGitlabUsers } from '@/shared/api/gitlab/endpoints/members/members';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { VM } from '@/shared/lib/view-models/vm';

type Mode = 'user' | 'email';
interface PickerProps {
  group: boolean;
  connection: GitLabConnection;
  excluded: number[];
  disabled: boolean;
  onChange: (target: InviteTarget | null) => void;
}

export class MemberPickerVM extends VM<PickerProps> {
  @observable accessor mode: Mode = 'user';
  @observable accessor search = '';
  @observableRef accessor selected: GitLabUserDC | undefined;
  @observableRef accessor users: GitLabUserDC[] | undefined;
  @observableRef accessor error: unknown;
  private controller?: AbortController;
  private timer?: number;

  @computed get term() {
    return this.mode === 'user' && !this.selected
      ? this.search.trim().replace(/^@/, '')
      : '';
  }

  @computed get matches() {
    return this.users?.filter(({ id }) => !this.payload.excluded.includes(id));
  }

  protected override willMount() {
    reaction(() => this.term, this.lookup, { signal: this.unmountSignal });
    this.unmountSignal.addEventListener('abort', () => this.cancelLookup(), {
      once: true,
    });
  }

  private cancelLookup() {
    window.clearTimeout(this.timer);
    this.controller?.abort();
  }

  @actionBound private lookup(term: string) {
    this.cancelLookup();
    this.users = undefined;
    this.error = undefined;
    if (term.length < 2) return;
    const { connection } = this.payload;
    const controller = new AbortController();
    this.controller = controller;
    const { signal } = controller;
    this.timer = window.setTimeout(() => {
      void findGitlabUsers(connection, term, signal).then(
        (users) => {
          if (!signal.aborted)
            runInAction(() => {
              this.users = users;
            });
        },
        (error: unknown) => {
          if (!signal.aborted)
            runInAction(() => {
              this.error = error;
            });
        },
      );
    }, 250);
  }

  @actionBound setSearch(value: string) {
    this.search = value;
  }

  @actionBound setMode(mode: Mode) {
    this.mode = mode;
    this.clear();
  }

  @actionBound clear() {
    this.search = '';
    this.selected = undefined;
    this.payload.onChange(null);
  }

  @actionBound setEmail(value: string, valid: boolean) {
    this.search = value;
    this.payload.onChange(valid ? { email: value.trim() } : null);
  }

  @actionBound select(user: GitLabUserDC) {
    this.selected = user;
    this.payload.onChange({ user_id: user.id });
  }
}
