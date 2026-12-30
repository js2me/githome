import { actionBound, computed, observableRef, reaction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { gitlabApi } from '@/shared/api/gitlab';
import type {
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab/data-contracts';
import { loadRequestedPatch } from '@/shared/api/gitlab/endpoints/merge-requests/file-patch/load';
import { readPushRepository } from '@/shared/api/gitlab/endpoints/merge-requests/versions/compare-pushes';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import {
  createMergeRequestChangesQuery,
  createMergeRequestDiffStatsQuery,
  createMergeRequestVersionsQuery,
} from '@/shared/api/gitlab/queries/merge-requests/diff';
import {
  mergeRequestDiffScope,
  type ReviewDiffSnapshot,
} from '@/shared/api/gitlab/queries/merge-requests/diff-key';
import { isFullCommitSha } from '@/shared/lib/gitlab/commit-sha';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import { requireSavedQuery } from '@/shared/lib/query/read-saved-query';
import { hasTransportFailure } from '@/shared/lib/query/transport-error';
import type { Globals } from '@/shared/model/globals';
import { getMrDiffStats } from './mr-diff-stats';
import { resolvePushComparison } from './versions/comparison';
import { withoutWhitespaceChanges } from './versions/whitespace';

export type MergeRequestGitDiffContext = {
  project: GitLabProjectDC;
  mergeRequestIid: number;
};

export interface MergeRequestGitDiffParams {
  globals: Globals;
  readonly abortSignal: AbortSignal;
  readonly params: () => MergeRequestGitDiffContext | false;
  readonly target?: () =>
    | { projectId: number; mergeRequestIid: number }
    | false;
  readonly getMergeRequestDetail: () => GitLabMergeRequestDC | null;
  readonly getRequestedVersionId?: () => number | null;
  readonly getCompareVersionId?: () => number | null;
  readonly getIgnoreWhitespace?: () => boolean;
}

export class MergeRequestGitDiff {
  changesQuery;
  private readonly diffStatsQuery;
  versionsQuery;

  @observableRef private accessor selection: {
    scope: string;
    version: GitLabMergeRequestVersionDC;
  } | null = null;
  @observableRef
  private accessor previousLatestDiff: ReviewDiffSnapshot | null = null;

  constructor(private readonly options: MergeRequestGitDiffParams) {
    this.versionsQuery = createMergeRequestVersionsQuery({
      globals: options.globals,
      abortSignal: options.abortSignal,
      queryOptions: {
        retry: 1,
        placeholderData: (previousVersions, previousQuery) =>
          previousQuery?.queryKey.at(-2) === this.scope
            ? previousVersions
            : undefined,
      },
      params: () => {
        const mr = options.params();
        const scope = this.scope;
        const revision = this.latestRevision;
        return mr && scope && revision ? { ...mr, revision, scope } : false;
      },
    });

    const diffQueryOptions = {
      globals: options.globals,
      abortSignal: options.abortSignal,
      params: () => {
        const mr = options.params();
        const version = this.selectedVersion;
        const revision = this.revision;
        if (!mr || !revision) {
          return false;
        }

        return {
          ...mr,
          revision,
          version,
          comparison: this.comparison,
          detail: version ? null : options.getMergeRequestDetail(),
        };
      },
    } satisfies Parameters<typeof createMergeRequestChangesQuery>[0];
    this.changesQuery = createMergeRequestChangesQuery(diffQueryOptions);
    this.diffStatsQuery = createMergeRequestDiffStatsQuery({
      ...diffQueryOptions,
      params: () => (this.comparing ? false : diffQueryOptions.params()),
    });

    reaction(
      () => this.scope,
      () => {
        this.selection = null;
        this.previousLatestDiff = null;
      },
      { signal: options.abortSignal },
    );
    reaction(
      () => (this.isLatestSelected ? this.currentReviewDiff : null),
      (snapshot) => {
        if (snapshot?.complete) this.previousLatestDiff = snapshot;
      },
      { fireImmediately: true, signal: options.abortSignal },
    );
  }

  @computed
  private get target() {
    if (this.options.target) return this.options.target();
    const mr = this.options.params();
    return (
      mr && { projectId: mr.project.id, mergeRequestIid: mr.mergeRequestIid }
    );
  }

  @computed
  private get scope(): string {
    const mr = this.target;
    const connection = this.options.globals.stores.settings.activeConnection;
    return mr && connection
      ? mergeRequestDiffScope(connection, mr.projectId, mr.mergeRequestIid)
      : '';
  }

  @computed
  private get latestRevision(): string {
    const detail = this.options.getMergeRequestDetail();
    if (!detail) {
      return '';
    }

    const refs = detail.diff_refs;
    return refs?.head_sha
      ? JSON.stringify([refs.base_sha, refs.start_sha, refs.head_sha])
      : detail.sha || detail.updated_at;
  }

  private get isLatestSelected() {
    return (
      !this.comparing &&
      !this.selectedVersion &&
      !this.options.getRequestedVersionId?.()
    );
  }

  @computed get compareVersionId() {
    return this.options.getCompareVersionId?.() ?? null;
  }

  @computed get comparing() {
    return this.compareVersionId !== null;
  }

  @computed get ignoreWhitespace() {
    return this.options.getIgnoreWhitespace?.() ?? false;
  }

  @computed get readOnlyRows() {
    return this.comparing || this.ignoreWhitespace;
  }

  @computed get comparison() {
    const fromId = this.compareVersionId;
    const target = this.target;
    if (fromId === null || !target) return undefined;
    return resolvePushComparison(
      this.versions,
      fromId,
      this.selectedVersionId,
      this.options.getMergeRequestDetail()?.source_project_id ??
        target.projectId,
    );
  }

  @computed private get currentReviewDiff(): ReviewDiffSnapshot | null {
    const snapshot = this.changesQuery.data;
    if (!snapshot || !this.revision) return null;
    const version = this.selectedVersion;
    const detail = this.options.getMergeRequestDetail();
    const refs = detail?.diff_refs;
    return {
      ...snapshot,
      revision: this.revision,
      scope: this.scope,
      headRef: version
        ? version.head_commit_sha
        : refs?.head_sha || detail?.sha,
      baseRef:
        this.comparison?.from ??
        (version
          ? version.base_commit_sha || version.start_commit_sha
          : refs?.base_sha || refs?.start_sha),
    };
  }

  @computed private get originalDiff() {
    const current = this.currentReviewDiff;
    if (!this.isLatestSelected || current?.complete || !this.scope)
      return current;
    // Keep the complete readable diff until the new revision can replace it.
    // The underlying queries still expose only current data to review actions.
    const previous =
      this.previousLatestDiff ??
      this.options.globals.offline?.latestDiff(this.scope);
    return previous?.scope === this.scope ? previous : current;
  }

  @computed get reviewDiff() {
    const diff = this.originalDiff;
    if (!diff || !this.ignoreWhitespace) return diff;
    return { ...diff, changes: withoutWhitespaceChanges(diff.changes) };
  }

  @computed get hiddenWhitespaceFiles() {
    return (
      (this.originalDiff?.changes.length ?? 0) -
      (this.reviewDiff?.changes.length ?? 0)
    );
  }

  @computed get showingPreviousDiff() {
    const displayed = this.reviewDiff;
    return Boolean(displayed && displayed.revision !== this.revision);
  }

  @computed get requiresLatestVersion() {
    if (this.comparing) return true;
    // A pinned diff can match its own revision while GitLab would approve
    // a different HEAD. The versions query may still hold the previous list.
    const version = this.selectedVersion;
    if (!version) return Boolean(this.options.getRequestedVersionId?.());
    const detail = this.options.getMergeRequestDetail();
    const refs = detail?.diff_refs;
    return (
      !refs ||
      version.id !== this.versions[0]?.id ||
      version.head_commit_sha !== refs.head_sha ||
      version.base_commit_sha !== refs.base_sha ||
      version.start_commit_sha !== refs.start_sha ||
      Boolean(detail.sha && detail.sha !== version.head_commit_sha)
    );
  }

  @computed
  get revision(): string {
    if (this.comparing) {
      const pair = this.comparison;
      return this.scope && pair
        ? JSON.stringify([
            this.scope,
            [
              'compare',
              pair.fromId,
              pair.toId,
              pair.from,
              pair.to,
              pair.sourceProjectId,
            ],
          ])
        : '';
    }
    const version = this.selectedVersion;
    if (this.options.getRequestedVersionId?.() && !version) return '';
    return this.getRevisionForVersion(version);
  }

  getRevisionForVersion(version: GitLabMergeRequestVersionDC | null): string {
    const latest = version ? '' : this.latestRevision;
    return this.scope && (version || latest)
      ? JSON.stringify([
          this.scope,
          version ? ['version', version.id] : ['latest', latest],
        ])
      : '';
  }

  @computed
  get changes(): GitLabMergeRequestChangeDC[] | null {
    const snapshot = this.changesQuery.data;
    return snapshot?.complete ? snapshot.changes : null;
  }

  @computed
  get displayChanges(): GitLabMergeRequestChangeDC[] | null {
    if (!this.ignoreWhitespace) return this.changesQuery.data?.changes ?? null;
    return this.showingPreviousDiff ? null : (this.reviewDiff?.changes ?? null);
  }

  @computed
  get diffStats() {
    const displayed = this.reviewDiff;
    if (this.readOnlyRows)
      return displayed?.complete ? getMrDiffStats(displayed.changes) : null;
    if (displayed && displayed.revision !== this.revision)
      return getMrDiffStats(displayed.changes);
    const stats = this.diffStatsQuery.data;
    if (stats) return stats;

    const changes = displayed?.complete ? displayed.changes : null;
    if (!changes) return null;
    return getMrDiffStats(
      changes,
      this.selectedVersion
        ? undefined
        : this.options.getMergeRequestDetail()?.changes_count,
    );
  }

  @computed
  get versions(): GitLabMergeRequestVersionDC[] {
    return this.versionsQuery.data ?? [];
  }

  @computed
  get selectedVersion(): GitLabMergeRequestVersionDC | null {
    const requested = this.options.getRequestedVersionId?.();
    if (requested)
      return this.versions.find(({ id }) => id === requested) ?? null;
    return this.selection?.scope === this.scope ? this.selection.version : null;
  }

  @computed
  get selectedVersionId(): number | null {
    return this.selectedVersion?.id ?? null;
  }

  private get activeQuery() {
    return (this.comparing && !this.comparison) ||
      (this.options.getRequestedVersionId?.() && !this.selectedVersion)
      ? this.versionsQuery
      : this.changesQuery;
  }

  @computed
  get connectionFailed() {
    return hasTransportFailure(this.activeQuery);
  }

  @computed
  get unavailable() {
    return !isOnline() || this.connectionFailed;
  }

  @computed
  get isLoading() {
    return (
      !this.unavailable && this.changes === null && this.activeQuery.isFetching
    );
  }

  @computed
  get errorMessage() {
    if (this.unavailable)
      return this.reviewDiff?.complete ? null : t('connection.diffNotCached');
    const error = this.activeQuery.error;
    if (!error) {
      if (
        this.activeQuery === this.versionsQuery &&
        this.versionsQuery.isSuccess &&
        !this.isLoading
      )
        return t('review.couldNotLoadChanges');
      return null;
    }

    return error instanceof Error
      ? error.message
      : t('review.couldNotLoadChanges');
  }

  @actionBound
  selectVersion(id: number | null) {
    const version =
      id === null ? null : this.versions.find((item) => item.id === id);
    this.selection = version ? { scope: this.scope, version } : null;
  }

  @computed get loadRequestedPatch() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const context = this.options.params();
    const { baseRef, headRef } = this.reviewDiff ?? {};
    if (
      !connection ||
      !context ||
      !headRef ||
      !baseRef ||
      !isFullCommitSha(baseRef) ||
      !isFullCommitSha(headRef)
    )
      return undefined;
    const { project, mergeRequestIid } = context;
    const target = {
      projectId: project.id,
      sourceProjectId:
        this.comparison?.sourceProjectId ??
        this.options.getMergeRequestDetail()?.source_project_id ??
        project.id,
      projectPath: project.path_with_namespace,
      iid: mergeRequestIid,
      versionId:
        this.selectedVersionId ??
        this.versions.find(
          (version) =>
            version.head_commit_sha === headRef &&
            version.base_commit_sha === baseRef,
        )?.id,
      comparison: !!this.comparison,
      base: baseRef,
      head: headRef,
    };
    const ignoreWhitespace = this.ignoreWhitespace;
    return async (change: GitLabMergeRequestChangeDC, signal: AbortSignal) => {
      if (!isOnline()) throw new LocalizedError('connection.offline');
      const result = await loadRequestedPatch(
        connection,
        target,
        change,
        signal,
      );
      if (!ignoreWhitespace) return result;
      const [filtered] = withoutWhitespaceChanges([
        { ...change, diff: result.patch, too_large: false, collapsed: false },
      ]);
      return { ...result, patch: filtered?.diff ?? '' };
    };
  }

  @actionBound
  async loadFileContent(filePath: string, ref: string, priority = false) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.target;

    if (!connection || !mr) {
      throw new LocalizedError('review.noRepositorySelected');
    }

    const source = this.comparison?.sourceProjectId ?? mr.projectId;
    const queryKey = [
      'merge-request-file',
      ...gitlabConnectionKey(connection),
      source === mr.projectId ? source : [source, mr.projectId],
      ref,
      filePath,
      'Content',
    ];
    if (!isOnline()) return requireSavedQuery<string>(queryKey);
    return queryClient.ensureQueryData({
      queryKey,
      queryFn: () =>
        readPushRepository(source, mr.projectId, (projectId) =>
          gitlabApi.getRepositoryFileContent(
            connection,
            projectId,
            filePath,
            ref,
            this.options.abortSignal,
            priority,
          ),
        ),
    });
  }

  @actionBound
  async loadFileImage(filePath: string, ref: string, signal: AbortSignal) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.target;

    if (!connection || !mr) {
      throw new LocalizedError('review.noRepositorySelected');
    }

    const source = this.comparison?.sourceProjectId ?? mr.projectId;
    const queryKey = [
      'merge-request-file',
      ...gitlabConnectionKey(connection),
      source === mr.projectId ? source : [source, mr.projectId],
      ref,
      filePath,
      'Image',
    ];
    if (!isOnline()) return requireSavedQuery<Blob>(queryKey);
    return queryClient.ensureQueryData({
      queryKey,
      queryFn: () =>
        readPushRepository(source, mr.projectId, (projectId) =>
          gitlabApi.getRepositoryFileImage(
            connection,
            projectId,
            filePath,
            ref,
            AbortSignal.any([signal, this.options.abortSignal]),
          ),
        ),
    });
  }

  invalidate() {
    return Promise.all([
      this.changesQuery.invalidate(),
      this.diffStatsQuery.invalidate(),
      this.versionsQuery.invalidate(),
    ]);
  }
}
