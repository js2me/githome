import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { createMergeRequestNavItemId } from '@/features/workspace-navigation/model/merge-requests/merge-request-nav';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type {
  GitLabMergeRequestDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import {
  createMergeRequest,
  type MergeRequestFields,
  type MergeRequestOperation,
  manageMergeRequest,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/actions';
import {
  readConflicts,
  resolveConflicts,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/conflicts';
import { removeDependency } from '@/shared/api/gitlab/endpoints/merge-requests/management/dependencies';
import { applyMergedCommit } from '@/shared/api/gitlab/endpoints/merge-requests/management/merged-commit';
import { gitlabRestResourceKey } from '@/shared/api/gitlab/queries/core/keys';
import {
  invalidateMergeRequestLists,
  patchMergeRequestDetail,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { dependencyError, linkRequest } from './dependencies';
import { formText, newRequestFields, requestFields } from './fields';

export const actionLabels = {
  dependencies: 'mrManage.dependencies',
  conflicts: 'mrManage.conflicts',
  revert: 'mrManage.revert',
  cherry_pick: 'mrManage.cherryPick',
  create: 'mrManage.create',
  edit: 'mrManage.edit',
  reopen: 'mrManage.reopen',
  delete: 'mrManage.delete',
  rebase: 'mrManage.rebase',
  subscribe: 'issues.subscribe',
  unsubscribe: 'issues.unsubscribe',
  todo: 'issues.todo',
  pipelines: 'pipelines.runPipeline',
  lock: 'mrManage.lock',
  unlock: 'mrManage.unlock',
  time: 'issues.time',
} as const satisfies Record<string, MessageKey>;
export type ManagementAction = keyof typeof actionLabels;

interface Props {
  action: ManagementAction;
  project: GitLabProjectDC;
  connection: GitLabConnection;
  request?: GitLabMergeRequestDC;
  onClose: () => void;
  onChanged?: () => void;
}
export class ManageMergeRequestVM extends WorkspaceVM<Props> {
  readonly request = this.payload.request;
  readonly project = this.payload.project;
  readonly connection = this.payload.connection;
  readonly action = this.payload.action;
  @observable accessor busy = false;
  @observable accessor error = '';
  @observable accessor result = '';
  @observable accessor targetId = this.project.id;
  @observableRef accessor metadata: MergeRequestFields = {};
  @actionBound patch(fields: MergeRequestFields) {
    this.metadata = { ...this.metadata, ...fields };
  }
  @actionBound switchTarget(id: number) {
    this.targetId = id;
    this.metadata = {};
  }
  get current() {
    const active = this.globals.stores.settings.activeConnection;
    return (
      !this.unmountSignal.aborted &&
      active?.id === this.connection.id &&
      active.gitlabUrl === this.connection.gitlabUrl &&
      active.credentialsRevision === this.connection.credentialsRevision &&
      this.payload.project.id === this.project.id &&
      this.payload.request?.iid === this.request?.iid
    );
  }
  private operation(
    data: FormData,
    mr: GitLabMergeRequestDC,
  ): MergeRequestOperation {
    switch (this.action) {
      case 'edit':
        return {
          type: 'edit',
          fields: { ...requestFields(data, mr), ...this.metadata },
        };
      case 'reopen':
        return { type: 'edit', fields: { state_event: 'reopen' } };
      case 'lock':
      case 'unlock':
        return {
          type: 'edit',
          fields: { discussion_locked: this.action === 'lock' },
        };
      case 'rebase':
        return { type: 'rebase', skipCI: data.has('skip') };
      case 'delete':
        if (formText(data, 'confirm') !== `!${mr.iid}`)
          throw new LocalizedError('mrManage.confirm', { iid: mr.iid });
        return { type: 'delete' };
      case 'time': {
        const type = formText(data, 'time');
        if (type === 'reset_spent_time' || type === 'reset_time_estimate')
          return { type };
        const duration = formText(data, 'duration');
        if ((type === 'add_spent_time' || type === 'time_estimate') && duration)
          return { type, duration };
        throw new LocalizedError('mrManage.required');
      }
      case 'dependencies':
      case 'conflicts':
      case 'revert':
      case 'cherry_pick':
      case 'create':
        throw new LocalizedError('common.couldNotCompleteTheAction');
      default:
        return { type: this.action };
    }
  }
  private async create(data: FormData) {
    const { connection, project, action, globals } = this;
    const id = project.id;
    if (action !== 'create')
      throw new LocalizedError('review.noMergeRequestSelected');
    const fields = newRequestFields(data, id);
    const created = await createMergeRequest(connection, id, {
      ...fields,
      ...this.metadata,
    });
    const target = created.project_id ?? fields.target_project_id ?? id;
    invalidateMergeRequestLists(connection, target);
    if (this.current) {
      this.payload.onClose();
      if (target === id)
        globals.navigation.mergeRequests.open(
          connection.id,
          project,
          created.iid,
          created.title,
        );
      else
        void globals.routes.mergeRequest.open({
          projectId: String(target),
          mergeRequestIid: String(created.iid),
        });
    }
  }
  private conflictSnapshot?: Awaited<ReturnType<typeof readConflicts>>;
  private get conflictTarget() {
    if (!this.request)
      throw new LocalizedError('review.noMergeRequestSelected');
    return {
      connection: this.connection,
      projectPath: this.project.path_with_namespace,
      iid: this.request.iid,
      signal: this.unmountSignal,
    };
  }
  async loadConflicts() {
    this.conflictSnapshot = await readConflicts(this.conflictTarget);
    return this.conflictSnapshot;
  }
  private async postMerge(
    data: FormData,
    action: 'revert' | 'cherry_pick',
    request: GitLabMergeRequestDC,
  ) {
    const commit = await applyMergedCommit(
      this.connection,
      this.project.id,
      request,
      action,
      formText(data, 'branch'),
      formText(data, 'message'),
    );
    for (const resource of ['branches', 'commits', 'tree']) {
      void queryClient.invalidateQueries({
        queryKey: gitlabRestResourceKey(
          this.connection,
          `/projects/${this.project.id}/repository/${resource}`,
        ),
      });
    }
    runInAction(() => {
      this.result = t('mrManage.committed', { sha: commit.id.slice(0, 12) });
    });
  }
  private async link(data: FormData, request: GitLabMergeRequestDC) {
    const { connection } = this;
    const id = this.project.id;
    if (!formText(data, 'reference')) return;
    const target = await linkRequest(
      connection,
      id,
      request,
      formText(data, 'reference'),
      formText(data, 'direction') === 'blocks',
      this.unmountSignal,
    );
    invalidateMergeRequestLists(connection, target.projectId);
    patchMergeRequestDetail(connection, target.projectId, target.iid, {}, true);
    if (this.current) {
      this.payload.onChanged?.();
      this.payload.onClose();
    }
  }
  private async save(data: FormData) {
    const { connection, project, request, action, globals } = this;
    const id = project.id;
    if (!request) return this.create(data);
    if (action === 'revert' || action === 'cherry_pick')
      return this.postMerge(data, action, request);
    if (action === 'conflicts') {
      if (!this.conflictSnapshot) return;
      await resolveConflicts(
        this.conflictTarget,
        this.conflictSnapshot,
        data.getAll('resolved').map(String),
        formText(data, 'message'),
      );
      invalidateMergeRequestLists(connection, id);
      patchMergeRequestDetail(connection, id, request.iid, {}, true);
      if (this.current) {
        this.payload.onChanged?.();
        this.payload.onClose();
      }
      return;
    }
    if (action === 'dependencies') return this.link(data, request);
    const operation = this.operation(data, request);
    if (operation.type === 'edit' && !Object.keys(operation.fields).length) {
      this.payload.onClose();
      return;
    }
    const updated = await manageMergeRequest(
      connection,
      id,
      request.iid,
      operation,
      this.unmountSignal,
    );
    invalidateMergeRequestLists(connection, id);
    if (action === 'delete') {
      const tabId = createMergeRequestNavItemId({
        connectionId: connection.id,
        projectId: id,
        mergeRequestIid: request.iid,
      });
      const tab = globals.stores.navTree.items.find(
        (item) => item.id === tabId,
      );
      if (tab) globals.navigation.mergeRequests.close(tab);
      else if (this.current)
        void globals.routes.mergeRequests.open({ projectId: String(id) });
      queryClient.removeQueries({
        queryKey: mergeRequestDetailKey(connection, id, request.iid),
      });
      if (this.current) this.payload.onClose();
      return;
    }
    patchMergeRequestDetail(connection, id, request.iid, updated ?? {}, true);
    if (!this.current) return;
    this.payload.onChanged?.();
    if (
      action === 'rebase' &&
      (updated?.merge_error || updated?.rebase_in_progress)
    ) {
      runInAction(() => {
        this.result = updated.merge_error || t('mrManage.queued');
      });
    } else if (action === 'todo') {
      runInAction(() => {
        this.result = t('issues.todoAdded');
      });
    } else this.payload.onClose();
  }
  @actionBound async unlink(blockId: number) {
    if (
      !this.current ||
      !this.request ||
      this.action !== 'dependencies' ||
      this.busy
    )
      return false;
    this.error = '';
    this.busy = true;
    try {
      await removeDependency(
        this.connection,
        this.project.id,
        this.request.iid,
        blockId,
      );
      invalidateMergeRequestLists(this.connection, this.project.id);
      if (this.current) this.payload.onChanged?.();
      return this.current;
    } catch (error) {
      runInAction(() => {
        this.error = dependencyError(error);
      });
      return false;
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
  @actionBound async submit(form: HTMLFormElement) {
    if (!this.current || this.busy || this.result) return;
    this.error = '';
    const data = new FormData(form);
    this.busy = true;
    try {
      await this.save(data);
    } catch (error) {
      runInAction(() => {
        this.error =
          this.action === 'dependencies'
            ? dependencyError(error)
            : error instanceof Error
              ? error.message
              : t('common.couldNotCompleteTheAction');
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
