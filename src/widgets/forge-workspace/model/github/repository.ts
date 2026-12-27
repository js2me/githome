import { actionBound, computed } from '@xmob/core';
import type { ForgePullRequestFilter } from '@/shared/api/forge/contracts';
import { forgeKey } from '@/shared/lib/forge/keys';
import {
  createForgeAccountQuery,
  createForgeList,
} from '@/shared/lib/forge/queries';
import { GithubWorkspacePart } from './workspace-part';

export class GithubRepositoryModel extends GithubWorkspacePart {
  @computed get scope() {
    const {
      repository,
      number,
      payload: { session },
    } = this.parent;
    return session.github && repository && number == null
      ? { session, github: session.github, repository }
      : null;
  }

  @computed get isFiles() {
    return Boolean(
      this.scope && this.parent.globals.query.data.view === 'files',
    );
  }

  @computed get filter(): ForgePullRequestFilter {
    const filter = this.parent.globals.query.data.state;
    return filter === 'mine' || filter === 'merged' || filter === 'closed'
      ? filter
      : 'opened';
  }

  @computed get search() {
    return this.parent.globals.query.data.q?.trim() ?? '';
  }

  readonly account = createForgeAccountQuery(
    () =>
      this.scope && !this.isFiles && this.filter === 'mine'
        ? this.scope.session
        : null,
    this.parent.unmountSignal,
  );

  readonly pullRequests = createForgeList(
    this.parent.unmountSignal,
    () => {
      const scope = this.scope;
      const filter = this.filter;
      const username =
        filter === 'mine' ? this.account.data?.username : undefined;
      return !scope || this.isFiles || (filter === 'mine' && !username)
        ? null
        : { ...scope, filter, username, search: this.search };
    },
    ({ session, repository, filter, username, search }) =>
      forgeKey(
        session,
        'repositories',
        repository,
        'pull-requests',
        filter,
        username ?? '',
        search,
      ),
    ({ github, repository, filter, username, search }, cursor, signal) =>
      github.listPullRequests(
        repository,
        filter,
        username,
        search,
        cursor,
        signal,
      ),
  );

  @actionBound setView(view: 'files' | 'pulls') {
    this.parent.globals.query.update({
      view: view === 'files' ? view : null,
      branch: null,
      commit: null,
      lines: null,
      dir: null,
      file: null,
    });
  }

  @actionBound setFilter(filter: ForgePullRequestFilter) {
    this.parent.globals.query.update({
      state: filter === 'opened' ? null : filter,
    });
  }

  @actionBound setSearch(q: string) {
    this.parent.globals.query.update({ q: q.trim() || null });
  }
}
