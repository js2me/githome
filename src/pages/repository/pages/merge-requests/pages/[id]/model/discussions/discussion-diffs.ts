import { compareStructural, observable, reaction } from 'mobx';
import type {
  MergeRequestGitDiff,
  MergeRequestGitDiffContext,
} from '@/features/merge-requests/model/mr-git-diff';
import type {
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabNotePositionDC,
} from '@/shared/api/gitlab';
import { gitlabApi } from '@/shared/api/gitlab';
import { defineGitlabApiQuery } from '@/shared/api/gitlab/queries/core/define-query';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { createMergeRequestChangesQuery } from '@/shared/api/gitlab/queries/merge-requests/diff';
import { isImagePath } from '@/shared/lib/image-path';
import type { Globals } from '@/shared/model/globals';
import {
  type DiscussionDiffLine,
  getDiscussionDiffExcerpt,
  getDiscussionRawAnchor,
  getDiscussionRawExcerpt,
  splitDiscussionFileContent,
} from './diff-excerpt';
import {
  findDiscussionDiffChange,
  getDiscussionDiffRevision,
} from './diff-revision';

type DiffRequest = MergeRequestGitDiffContext & {
  revision: string;
  version: GitLabMergeRequestVersionDC | null;
  detail: GitLabMergeRequestDC | null;
};

interface FileRequest {
  projectId: number;
  fallbackProjectId: number;
  path: string;
  ref: string;
}

const createDiscussionFileQuery = defineGitlabApiQuery<
  readonly string[],
  FileRequest
>({
  queryKey: ({ connection, projectId, fallbackProjectId, path, ref }) => [
    'merge-request-discussion-file',
    ...gitlabConnectionKey(connection),
    projectId,
    fallbackProjectId,
    path,
    ref,
  ],
  queryOptions: { retry: false, staleTime: Infinity },
  queryFn: async ({
    connection,
    projectId,
    fallbackProjectId,
    path,
    ref,
    signal,
  }) => {
    const readFile = async (id: number) =>
      splitDiscussionFileContent(
        await gitlabApi.getRepositoryFileContent(
          connection,
          id,
          path,
          ref,
          signal,
        ),
      );
    try {
      return await readFile(projectId);
    } catch (error) {
      signal.throwIfAborted();
      if (projectId === fallbackProjectId) throw error;
      return readFile(fallbackProjectId);
    }
  },
});

type ActiveQuery<T> = { controller: AbortController; query: T };

const syncQueries = <TRequest, TQuery>(
  active: Map<string, ActiveQuery<TQuery>>,
  requested: ReadonlyMap<string, TRequest>,
  signal: AbortSignal,
  create: (request: TRequest, signal: AbortSignal) => TQuery,
) => {
  for (const [key, { controller }] of active) {
    if (requested.has(key)) continue;
    controller.abort();
    active.delete(key);
  }
  for (const [key, request] of requested) {
    if (active.has(key) || signal.aborted) continue;
    const controller = new AbortController();
    active.set(key, {
      controller,
      query: create(request, AbortSignal.any([signal, controller.signal])),
    });
  }
};

interface DiscussionDiffOptions {
  gitDiff: MergeRequestGitDiff;
  globals: Globals;
  abortSignal: AbortSignal;
  params: () => MergeRequestGitDiffContext | false;
  getMergeRequestDetail: () => GitLabMergeRequestDC | null;
  getPositions: () => readonly GitLabNotePositionDC[];
}

interface DiscussionDiffPreview {
  change?: GitLabMergeRequestChangeDC;
  lines: readonly DiscussionDiffLine[];
  loading: boolean;
  outdated: boolean;
  versionId?: number;
}

export class MergeRequestDiscussionDiffs {
  private readonly diffQueries = observable.map<
    string,
    ActiveQuery<ReturnType<typeof createMergeRequestChangesQuery>>
  >(undefined, { deep: false });

  private readonly fileQueries = observable.map<
    string,
    ActiveQuery<ReturnType<typeof createDiscussionFileQuery>>
  >(undefined, { deep: false });

  constructor(private readonly options: DiscussionDiffOptions) {
    const { gitDiff, globals, abortSignal, getPositions } = options;
    reaction(
      () => {
        const requests = new Map<string, DiffRequest>();
        const mr = options.params();
        const detail = options.getMergeRequestDetail();
        if (!mr || !detail) return requests;
        for (const position of getPositions()) {
          const { revision, version } = this.getRevision(position, detail);
          if (!revision || revision === gitDiff.revision) continue;
          requests.set(revision, {
            ...mr,
            revision,
            version: version ?? null,
            detail: version ? null : detail,
          });
        }
        return requests;
      },
      (requests) => {
        syncQueries(
          this.diffQueries,
          requests,
          abortSignal,
          (request, signal) =>
            createMergeRequestChangesQuery({
              globals,
              abortSignal: signal,
              params: () =>
                gitDiff.getRevisionForVersion(request.version) ===
                request.revision
                  ? request
                  : false,
              queryOptions: { staleTime: Infinity },
            }),
        );
      },
      {
        signal: abortSignal,
        fireImmediately: true,
        equals: compareStructural,
      },
    );
    reaction(
      () => {
        const requests = new Map<string, FileRequest>();
        for (const position of getPositions()) {
          const file = this.getPreview(position).file;
          if (file) requests.set(file.key, file.request);
        }
        return requests;
      },
      (requests) => {
        syncQueries(
          this.fileQueries,
          requests,
          abortSignal,
          (request, signal) =>
            createDiscussionFileQuery({
              globals,
              abortSignal: signal,
              params: () => request,
            }),
        );
      },
      {
        signal: abortSignal,
        fireImmediately: true,
        equals: compareStructural,
      },
    );
  }

  private getRevision(
    position: GitLabNotePositionDC,
    detail: GitLabMergeRequestDC,
  ) {
    const { gitDiff } = this.options;
    const { outdated, version } = getDiscussionDiffRevision(
      position,
      detail,
      gitDiff.versions,
    );
    const versions = gitDiff.versionsQuery;
    return {
      outdated,
      version,
      revision:
        outdated && !version
          ? ''
          : gitDiff.getRevisionForVersion(version ?? null),
      pendingVersion:
        outdated &&
        !version &&
        ((!versions.data && !versions.error) || versions.isPlaceholderData),
    };
  }

  private getPreview(position: GitLabNotePositionDC) {
    const { gitDiff } = this.options;
    const mr = this.options.params();
    const detail = this.options.getMergeRequestDetail();
    if (!mr || !detail) {
      return { preview: { lines: [], loading: false, outdated: false } };
    }

    const { outdated, version, revision, pendingVersion } = this.getRevision(
      position,
      detail,
    );
    const query = !revision
      ? undefined
      : revision === gitDiff.revision
        ? gitDiff.changesQuery
        : this.diffQueries.get(revision)?.query;
    const snapshot = query?.data;
    const change =
      snapshot && findDiscussionDiffChange(position, snapshot.changes);
    const lines = getDiscussionDiffExcerpt(position, change);
    const preview: DiscussionDiffPreview = {
      change,
      lines,
      loading:
        !lines.length &&
        (pendingVersion ||
          (!!revision && !snapshot?.complete && !query?.error)),
      outdated,
      versionId: version?.id,
    };
    if (lines.length || preview.loading) return { preview };

    const anchor = getDiscussionRawAnchor(position);
    const path =
      anchor?.side === 'old'
        ? (position.old_path ?? change?.old_path)
        : (position.new_path ?? change?.new_path);
    if (!anchor || !path || path === '/dev/null' || isImagePath(path)) {
      return { preview };
    }

    const old = anchor.side === 'old';
    const ref = old
      ? (position.base_sha ??
        version?.base_commit_sha ??
        (outdated ? null : detail.diff_refs?.base_sha))
      : (position.head_sha ??
        version?.head_commit_sha ??
        (outdated ? null : detail.diff_refs?.head_sha));
    if (!ref) return { preview };

    const fallbackProjectId = mr.project.id;
    const projectId = old
      ? fallbackProjectId
      : (detail.source_project_id ?? fallbackProjectId);
    return {
      preview,
      file: {
        key: JSON.stringify([
          gitDiff.getRevisionForVersion(null),
          projectId,
          fallbackProjectId,
          path,
          ref,
        ]),
        request: { projectId, fallbackProjectId, path, ref },
        anchor,
      },
    };
  }

  forPosition(position: GitLabNotePositionDC): DiscussionDiffPreview {
    const { preview, file } = this.getPreview(position);
    if (!file) return preview;
    const query = this.fileQueries.get(file.key)?.query;
    return {
      ...preview,
      lines: query?.data
        ? getDiscussionRawExcerpt(file.anchor, query.data)
        : [],
      loading: !query?.data && !query?.error,
    };
  }
}
