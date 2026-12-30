import { computed } from '@xmob/core';
import {
  listBranchPipelines,
  listBranchRequests,
} from '@/shared/api/gitlab/endpoints/repository/activity/branches';
import {
  type FileRequestPage,
  listFileRequests,
} from '@/shared/api/gitlab/endpoints/repository/activity/file-requests';
import { gitlabFilesKey } from '@/shared/api/gitlab/queries/core/keys';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import {
  createScopedInfiniteQuery,
  createScopedQuery,
} from '@/shared/lib/query/create-scoped-query';
import type { FilesPageVM } from '../../vm';

interface FileCursor {
  since: string;
  after: string;
}

export class RepositoryActivity {
  private readonly branchRequests;
  private readonly branchPipelines;
  readonly fileRequests;

  constructor(private readonly files: FilesPageVM) {
    const abortSignal = files.unmountSignal;
    const queryOptions = { retry: false, staleTime: 30_000 };
    const scope = () => {
      const { projectId, project, connection, isFileRouteOpen } = files;
      if (
        !isFileRouteOpen ||
        !connection ||
        !projectId ||
        project?.id !== projectId
      )
        return null;
      return {
        connection,
        projectId,
        projectPath: project.path_with_namespace,
        key: ['repository-files', ...gitlabFilesKey(connection, projectId)],
        requests:
          project.merge_requests_enabled !== false &&
          project.merge_requests_access_level !== 'disabled',
      };
    };
    const branchScope = () =>
      files.operations.mode === 'branches' ? scope() : null;
    this.branchPipelines = createScopedQuery({
      abortSignal,
      queryOptions,
      scope: branchScope,
      disabledKey: ['files-branch-pipelines', null],
      queryKey: ({ key }) => [...key, 'branch-pipelines'],
      queryFn: ({ connection, projectId }, signal) =>
        listBranchPipelines(connection, projectId, signal),
    });
    this.branchRequests = createScopedQuery({
      abortSignal,
      queryOptions,
      scope: () => {
        const base = branchScope();
        const target = files.defaultBranch;
        return base?.requests && target ? { ...base, target } : null;
      },
      disabledKey: ['files-branch-requests', null],
      queryKey: ({ key, target }) => [...key, 'branch-requests', target],
      queryFn: ({ connection, projectId, target }, signal) =>
        listBranchRequests(connection, projectId, target, signal),
    });
    this.fileRequests = createScopedInfiniteQuery({
      abortSignal,
      queryOptions,
      scope: () => {
        const base = scope();
        const target = files.branchRef;
        const path = files.selectedFilePath;
        if (
          !base?.requests ||
          !base.projectPath ||
          !target ||
          !path ||
          files.commitsModel.selectedCommitSha ||
          !files.branchOptions.some((branch) => branch.name === target)
        )
          return null;
        return { ...base, target, path };
      },
      disabledKey: ['files-open-requests', null],
      queryKey: ({ key, projectPath, target, path }) => [
        ...key,
        'file-requests',
        projectPath,
        target,
        path,
      ],
      initialPageParam: undefined as FileCursor | undefined,
      getNextPageParam: (last: FileRequestPage, _pages, _cursor, cursors) =>
        last.next && !cursors.some((item) => item?.after === last.next)
          ? { since: last.since, after: last.next }
          : undefined,
      queryFn: ({ connection, projectPath, target, path }, cursor, signal) =>
        listFileRequests(connection, projectPath, target, path, signal, cursor),
    });
  }

  @computed get pipelines() {
    return new Map(this.branchPipelines.data?.map((item) => [item.ref, item]));
  }

  @computed get requests() {
    return new Map(this.branchRequests.data?.map((item) => [item.ref, item]));
  }

  @computed get count() {
    return this.fileRequests.data?.pages[0]?.count ?? 0;
  }

  @computed get items() {
    const items =
      this.fileRequests.data?.pages.flatMap((page) => page.items) ?? [];
    return [...new Map(items.map((item) => [item.iid, item])).values()];
  }

  requestHref(iid: string | number) {
    const { connection, projectId, globals } = this.files;
    if (!connection || !projectId) return;
    return globals.routes.mergeRequest.createUrl(
      { projectId, mergeRequestIid: String(iid) },
      accountQuery(connection.id),
      { mergeQuery: false },
    );
  }

  pipelineHref(id: number) {
    const { connection, projectId, globals } = this.files;
    if (!connection || !projectId) return;
    return globals.routes.pipelines.createUrl(
      { projectId },
      { ...accountQuery(connection.id), pipeline: String(id) },
      { mergeQuery: false },
    );
  }
}
