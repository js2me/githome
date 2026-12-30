import {
  actionBound,
  computed,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import {
  participants,
  relatedIssues,
} from '@/shared/api/gitlab/endpoints/merge-requests/relations/read';
import type { MessageKey } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { MrInfoModel } from '../../mr-info';
import { issueReference } from './links';

type Results =
  | { kind: 'issues'; data: Awaited<ReturnType<typeof relatedIssues>> }
  | { kind: 'people'; data: Awaited<ReturnType<typeof participants>> };

export class MrRelated {
  @observable accessor active: Results['kind'] | undefined;
  @observableRef accessor results: Results | undefined;
  @observable accessor search = '';
  @observable accessor loading = false;
  @observable accessor error: MessageKey | undefined;
  private request?: AbortController;

  constructor(
    private readonly info: MrInfoModel,
    private readonly signal: AbortSignal,
  ) {
    reaction(() => this.key, this.close, { signal });
    signal.addEventListener('abort', this.close, { once: true });
  }

  @computed get scope() {
    const context = this.info.mergeContext;
    const mr = this.info.mergeRequestDetail;
    if (
      !context ||
      !mr ||
      (context.connection.provider &&
        context.connection.provider !== 'gitlab') ||
      mr.project_id !== context.project.id ||
      mr.iid !== context.mergeRequestIid
    )
      return undefined;
    return {
      connection: context.connection,
      projectId: context.project.id,
      iid: mr.iid,
      mr,
    };
  }
  @computed private get key() {
    const scope = this.scope;
    if (!scope || !isOnline()) return '';
    const { connection, projectId, iid, mr } = scope;
    return JSON.stringify([
      connection.id,
      connection.gitlabUrl,
      connection.credentialsRevision,
      projectId,
      iid,
      mr.id,
      mr.state,
      mr.updated_at,
      mr.sha,
      mr.user_notes_count,
    ]);
  }
  @computed get online() {
    return !!this.key && !this.signal.aborted;
  }
  @computed get count() {
    const data = this.results;
    return data?.kind === 'issues' ? data.data.items.length : data?.data.length;
  }
  @computed get rows() {
    const scope = this.scope;
    const result = this.results;
    if (!scope || !result) return [];
    const query = this.search.trim().toLowerCase();
    if (result.kind === 'people')
      return result.data
        .filter((user) =>
          `${user.name} @${user.username}`.toLowerCase().includes(query),
        )
        .map((user) => ({ kind: 'people' as const, user }));
    return result.data.items
      .map(({ issue, closing }) => ({
        kind: 'issues' as const,
        issue,
        closing,
        reference: issueReference(issue, scope.projectId),
      }))
      .filter(({ issue, reference }) =>
        `${reference} ${issue.title}`.toLowerCase().includes(query),
      );
  }
  @computed get missing() {
    return this.results?.kind === 'issues'
      ? this.results.data.missing
      : undefined;
  }
  @actionBound setSearch(value: string) {
    this.search = value;
  }
  @actionBound close() {
    this.request?.abort();
    this.request = undefined;
    this.active = undefined;
    this.results = undefined;
    this.loading = false;
    this.search = '';
    this.error = undefined;
  }
  @actionBound toggle(kind: Results['kind']) {
    const closing = this.active === kind;
    this.close();
    if (closing || !this.online) return;
    this.active = kind;
    void this.refresh();
  }
  @actionBound async refresh() {
    const scope = this.scope;
    const key = this.key;
    if (!scope || !key || !this.active || this.loading || !this.online) return;
    const request = new AbortController();
    this.request = request;
    this.loading = true;
    this.error = undefined;
    try {
      const result: Results =
        this.active === 'issues'
          ? { kind: 'issues', data: await relatedIssues(scope, request.signal) }
          : { kind: 'people', data: await participants(scope, request.signal) };
      if (request.signal.aborted || key !== this.key) return;
      runInAction(() => {
        this.results = result;
        if ((this.count ?? 0) <= 5) this.search = '';
      });
    } catch (error) {
      if (request.signal.aborted || key !== this.key) return;
      runInAction(() => {
        this.results = undefined;
        const status =
          error instanceof Error && 'status' in error
            ? error.status
            : undefined;
        this.error =
          status === 401 || status === 403 || status === 404
            ? 'mrReports.denied'
            : 'mrReports.failed';
      });
    } finally {
      if (this.request === request)
        runInAction(() => {
          this.request = undefined;
          this.loading = false;
        });
    }
  }
}
