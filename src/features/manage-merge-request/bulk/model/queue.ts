import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import {
  BulkBlocked,
  type BulkScope,
  checkBulkLabels,
  readBulkRequest,
  sameRequest,
  writeBulkFields,
  writeBulkSubscription,
} from '@/shared/api/gitlab/endpoints/merge-requests/bulk/edit';
import {
  type BulkDraft,
  type EditPlan,
  fieldsApplied,
  planEdit,
  validDraft,
} from './plan';

export type RowStatus =
  | 'waiting'
  | 'checking'
  | 'ready'
  | 'unchanged'
  | 'unsupported'
  | 'stale'
  | 'scopeConflict'
  | 'labelChanged'
  | 'denied'
  | 'saving'
  | 'saved'
  | 'stopped'
  | 'limit'
  | 'failed'
  | 'partial'
  | 'rejected'
  | 'uncertain';
export class BulkRow {
  @observable accessor status: RowStatus = 'waiting';
  @observableRef accessor plan: EditPlan | undefined;
  snapshot?: GitLabMergeRequestDC;
  constructor(readonly item: GitLabMergeRequestDC) {}
}
function responseStatus(error: unknown) {
  return error instanceof Error &&
    'status' in error &&
    typeof error.status === 'number'
    ? error.status
    : 0;
}
function failure(error: unknown, wrote: boolean): RowStatus {
  if (error instanceof BulkBlocked) return error.reason;
  const status = responseStatus(error);
  if (status === 429) return 'limit';
  if ([401, 403].includes(status)) return 'denied';
  if (status === 409 || status === 404) return 'stale';
  if (status >= 400 && status < 500) return 'rejected';
  return wrote ? 'uncertain' : 'failed';
}

export class BulkQueue {
  @observable accessor done = 0;
  @observable accessor total = 0;
  @observable accessor stopping = false;
  @observable accessor phase:
    | 'edit'
    | 'checking'
    | 'preview'
    | 'saving'
    | 'results' = 'edit';
  @observableRef accessor rows: BulkRow[] = [];
  private selectedScope?: BulkScope;
  constructor(
    private readonly scope: () => BulkScope,
    private readonly signal: AbortSignal,
    private readonly refresh: (scope: BulkScope, iid: number) => void,
    private readonly refreshLists: (scope: BulkScope) => void,
  ) {}

  get busy() {
    return this.phase === 'checking' || this.phase === 'saving';
  }
  get ready() {
    return this.rows.filter((row) => row.status === 'ready');
  }
  get counts() {
    let saved = 0,
      skipped = 0;
    for (const row of this.rows) {
      if (row.status === 'saved') saved++;
      else if (
        [
          'unchanged',
          'stopped',
          'unsupported',
          'denied',
          'stale',
          'scopeConflict',
          'labelChanged',
        ].includes(row.status)
      )
        skipped++;
    }
    return { saved, skipped, failed: this.rows.length - saved - skipped };
  }

  @actionBound stop() {
    if (this.busy) this.stopping = true;
  }
  @actionBound back() {
    if (this.phase !== 'preview') return;
    this.rows = [];
    this.selectedScope = undefined;
    this.phase = 'edit';
  }
  @actionBound async preview(rows: GitLabMergeRequestDC[], draft: BulkDraft) {
    if (
      this.phase !== 'edit' ||
      !rows.length ||
      this.signal.aborted ||
      !validDraft(draft)
    )
      return;
    const { project, connection } = this.scope();
    this.selectedScope = {
      project: { ...project },
      connection: { ...connection },
    };
    this.rows = rows.map((item) => new BulkRow(item));
    await this.process(this.rows, draft);
  }
  @actionBound async apply() {
    if (this.phase !== 'preview' || !this.ready.length || this.signal.aborted)
      return;
    await this.process(this.ready);
  }
  @actionBound private async process(rows: BulkRow[], draft?: BulkDraft) {
    this.phase = draft ? 'checking' : 'saving';
    this.done = 0;
    this.total = rows.length;
    this.stopping = false;
    const scope = this.selectedScope!;
    let changed = false;
    try {
      for (const row of rows) {
        if (this.signal.aborted) return;
        if (this.stopping) {
          runInAction(() => {
            row.status = 'stopped';
          });
          continue;
        }
        runInAction(() => {
          row.status = draft ? 'checking' : 'saving';
        });
        const result = await this.processRow(scope, row, draft);
        if (result.wrote) {
          changed = true;
          this.refresh(scope, row.item.iid);
        }
        if (this.signal.aborted) return;
        runInAction(() => {
          row.status = result.status;
          this.done++;
          if (result.stop) this.stopping = true;
        });
      }
    } finally {
      if (changed) this.refreshLists(scope);
      runInAction(() => {
        this.stopping = false;
        this.phase = draft ? 'preview' : 'results';
      });
    }
  }

  private checkScope({ project, connection }: BulkScope) {
    this.signal.throwIfAborted();
    const current = this.scope();
    if (
      current.project.id !== project.id ||
      current.project.path_with_namespace !== project.path_with_namespace ||
      current.connection.id !== connection.id ||
      current.connection.gitlabUrl !== connection.gitlabUrl ||
      current.connection.credentialsRevision !==
        connection.credentialsRevision ||
      current.connection.gitToken !== connection.gitToken
    )
      throw new BulkBlocked('stale');
  }

  private async processRow(
    scope: BulkScope,
    row: BulkRow,
    draft?: BulkDraft,
  ): Promise<{ status: RowStatus; wrote: boolean; stop?: boolean }> {
    let wrote = false,
      updated = false;
    const { signal } = this;
    try {
      this.checkScope(scope);
      if (!draft && row.plan?.verifyLabels)
        await checkBulkLabels(scope, row.plan.verifyLabels, signal);
      const mr = await readBulkRequest(
        scope,
        row.snapshot ?? row.item,
        signal,
        !draft,
      );
      if (draft) {
        const plan = planEdit(mr, draft);
        runInAction(() => {
          row.snapshot = mr;
          row.plan = plan;
        });
        return { status: plan.lines.length ? 'ready' : 'unchanged', wrote };
      }
      const plan = row.plan;
      if (!plan) throw new BulkBlocked('stale');
      this.checkScope(scope);
      let current = mr;
      if (Object.keys(plan.fields).length) {
        wrote = true;
        current = await writeBulkFields(scope, mr.iid, plan.fields, signal);
        if (
          !sameRequest(current, mr, scope.project.id) ||
          !fieldsApplied(current, plan.fields)
        )
          return { status: 'uncertain', wrote };
        updated = true;
      }
      if (plan.subscribe !== undefined) {
        // A subscription is a second GitLab operation. Re-read the target
        // after the first write, and surface a partial result if it changed.
        if (updated)
          current = await readBulkRequest(
            scope,
            { ...current, subscribed: current.subscribed ?? mr.subscribed },
            signal,
            true,
          );
        this.checkScope(scope);
        if (current.subscribed !== plan.subscribe) {
          wrote = true;
          const response = await writeBulkSubscription(
            scope,
            mr.iid,
            plan.subscribe,
            signal,
          );
          if (
            !sameRequest(response, mr, scope.project.id) ||
            response.subscribed !== plan.subscribe
          )
            return { status: updated ? 'partial' : 'uncertain', wrote };
        }
      }
      return { status: 'saved', wrote };
    } catch (error) {
      return {
        status: updated ? 'partial' : failure(error, wrote),
        wrote,
        stop: [401, 429].includes(responseStatus(error)),
      };
    }
  }
}
