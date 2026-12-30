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
  type MergeRequestOperation,
  manageMergeRequest,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/actions';
import {
  readConflicts,
  resolveConflicts,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/conflicts';
import { removeDependency } from '@/shared/api/gitlab/endpoints/merge-requests/management/dependencies';
import { applyMergedCommit } from '@/shared/api/gitlab/endpoints/merge-requests/management/merged-commit';
import { finishMyTodo } from '@/shared/api/gitlab/endpoints/merge-requests/todos/my-todo';
import { forkDefault } from '@/shared/api/gitlab/endpoints/projects/forks/defaults';
import {
  invalidateMergeRequestLists,
  patchMergeRequestDetail,
} from '@/shared/api/gitlab/queries/merge-requests/cache';
import { mergeRequestDetailKey } from '@/shared/api/gitlab/queries/merge-requests/detail-key';
import { refreshRepository } from '@/shared/api/gitlab/queries/repository';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { canCreateMergeRequest } from './composer/permissions';
import { TargetDraft } from './composer/target';
import { ConflictDraft } from './conflicts/draft';
import { dependencyError, linkRequest } from './dependencies';
import { formText, newRequestFields, requestFields } from './fields';
import { TemplateLibrary } from './templates/catalog';
import { DescriptionDraft } from './templates/description';
import type { PendingTodo } from './todo';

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
  todo_done: 'mrManage.todoDone',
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
  todo?: PendingTodo;
  initialSourceBranch?: string;
  initialTargetBranch?: string;
  canManageMetadata?: boolean;
  canUploadFile?: boolean;
  canEditDependencies?: boolean;
  onClose: () => void;
  onChanged?: () => void;
}
export class ManageMergeRequestVM extends WorkspaceVM<Props> {
  readonly request = this.payload.request;
  readonly project = this.payload.project;
  readonly connection = this.payload.connection;
  readonly action = this.payload.action;
  readonly todo = this.payload.todo;
  readonly description = new DescriptionDraft(this.request);
  readonly templates = new TemplateLibrary(this.connection, this.project);
  @observable accessor busy = false;
  @observable accessor uploading = false;
  @actionBound setUploading(pending: boolean) {
    this.uploading = pending;
  }
  get writing() {
    return this.busy || this.uploading;
  }
  @observable accessor error = '';
  @observable accessor result = '';
  @observable accessor targetId = this.project.id;
  @observable accessor resolvingTarget =
    this.action === 'create' &&
    !this.payload.initialTargetBranch &&
    !!this.project.forked_from_project &&
    typeof this.project.mr_default_target_self === 'boolean';

  protected override willMount() {
    if (!this.resolvingTarget) return;
    // The effective target can change while cached project details stay fresh.
    // Resolve it once before rendering any target-specific templates or uploads.
    void forkDefault(this.connection, this.project, this.unmountSignal)
      .then((id) => {
        if (this.current)
          runInAction(() => {
            this.targetId = id;
          });
      })
      .catch(() => {})
      .finally(() => {
        if (this.current)
          runInAction(() => {
            this.resolvingTarget = false;
          });
      });
  }
  private readonly localDraft = new TargetDraft(
    this.request,
    this.payload.initialTargetBranch,
  );
  private readonly upstreamDraft = new TargetDraft();
  @actionBound selectTarget(id: number) {
    if (
      id === this.targetId ||
      (id !== this.project.id && id !== this.project.forked_from_project?.id)
    )
      return;
    this.targetId = id;
    // Do not display a fork's automatic description as upstream content
    // while waiting for the new template or if its catalog is inaccessible.
    this.description.prefill('');
  }
  get target() {
    return this.targetId === this.project.id
      ? this.localDraft
      : this.upstreamDraft;
  }
  get hasMetadataChanges() {
    return (
      !!Object.keys(this.localDraft.changes).length ||
      !!Object.keys(this.upstreamDraft.changes).length ||
      this.upstreamDraft.collaboration ||
      (this.upstreamDraft.branch != null &&
        this.upstreamDraft.branch !==
          this.project.forked_from_project?.default_branch)
    );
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
          fields: {
            ...requestFields(data, mr),
            ...(this.payload.canManageMetadata !== false &&
              this.target.changes),
          },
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
      case 'todo_done':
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
    if (action !== 'create' || this.resolvingTarget)
      throw new LocalizedError('review.noMergeRequestSelected');
    if (!canCreateMergeRequest(this.payload.project))
      throw new LocalizedError('common.couldNotCompleteTheAction');
    const fields = newRequestFields(data, id);
    if (
      (fields.target_project_id ?? id) !== this.targetId ||
      (this.target.branch == null && this.target.routing.pending)
    )
      throw new LocalizedError('mrManage.required');
    const created = await createMergeRequest(connection, id, {
      ...fields,
      ...this.target.changes,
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
  @observableRef accessor conflictDraft: ConflictDraft | undefined;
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
    const draft = new ConflictDraft(this.conflictSnapshot.files);
    runInAction(() => {
      this.conflictDraft = draft;
    });
    return draft;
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
    refreshRepository(this.connection, this.project.id);
    runInAction(() => {
      this.result = t('mrManage.committed', { sha: commit.id.slice(0, 12) });
    });
  }
  private async link(data: FormData, request: GitLabMergeRequestDC) {
    const { connection } = this;
    const id = this.project.id;
    if (
      this.payload.canEditDependencies === false ||
      !formText(data, 'reference')
    )
      return;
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
  private async completeTodo(request: GitLabMergeRequestDC) {
    const { project, connection } = this;
    const id = project.id;
    const todo = this.todo;
    if (!todo || request.project_id !== id)
      throw new LocalizedError('mrManage.todoChanged');
    await finishMyTodo(
      connection,
      {
        projectId: id,
        projectPath: project.path_with_namespace,
        iid: request.iid,
        mergeRequestId: request.id,
        userId: todo.userId,
      },
      todo.id,
      this.unmountSignal,
      () =>
        this.current &&
        this.payload.request?.id === request.id &&
        this.payload.todo?.id === todo.id &&
        this.payload.todo.userId === todo.userId,
    );
    if (this.current)
      runInAction(() => {
        this.result = t('mrManage.todoCompleted');
      });
  }
  private async save(data: FormData) {
    const { connection, project, request, action, globals } = this;
    const id = project.id;
    if (!request) return this.create(data);
    if (action === 'todo_done') return this.completeTodo(request);
    if (action === 'revert' || action === 'cherry_pick')
      return this.postMerge(data, action, request);
    if (action === 'conflicts') {
      if (!this.conflictSnapshot || !this.conflictDraft) return;
      await resolveConflicts(
        this.conflictTarget,
        this.conflictSnapshot,
        this.conflictDraft.files.map((file) => file.text),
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
      // Dispose the modal's history guard before closing the active tab.
      const current = this.current;
      if (current) this.payload.onClose();
      if (tab) globals.navigation.mergeRequests.close(tab);
      else if (current)
        void globals.routes.mergeRequests.open({ projectId: String(id) });
      queryClient.removeQueries({
        queryKey: mergeRequestDetailKey(connection, id, request.iid),
      });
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
      this.payload.canEditDependencies === false ||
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
    if (!this.current || this.writing || this.result) return;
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
