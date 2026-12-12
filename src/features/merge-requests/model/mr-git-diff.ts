import { actionBound, computed, observableRef, reaction } from 'mobx';
import { queryClient } from 'mobx-tanstack-query/preset';
import type {
  GitLabMergeRequestChangeDC,
  GitLabMergeRequestDC,
  GitLabMergeRequestVersionDC,
  GitLabProjectDC,
} from '@/shared/api/gitlab';
import { gitlabApi } from '@/shared/api/gitlab';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import {
  createMergeRequestChangesQuery,
  createMergeRequestDiffStatsQuery,
  createMergeRequestVersionsQuery,
} from '@/shared/api/gitlab/queries/merge-requests/diff';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { Globals } from '@/shared/model/globals';
import { getMrDiffStats } from './mr-diff-stats';

export type MergeRequestGitDiffContext = {
  project: GitLabProjectDC;
  mergeRequestIid: number;
};

export interface MergeRequestGitDiffParams {
  globals: Globals;
  readonly abortSignal: AbortSignal;
  readonly params: () => MergeRequestGitDiffContext | false;
  readonly getMergeRequestDetail: () => GitLabMergeRequestDC | null;
  readonly getRequestedVersionId?: () => number | null;
}

interface ReviewDiffSnapshot {
  revision: string;
  scope: string;
  changes: GitLabMergeRequestChangeDC[];
  complete: boolean;
  headRef?: string;
  baseRef?: string;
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
          detail: version ? null : options.getMergeRequestDetail(),
        };
      },
    } satisfies Parameters<typeof createMergeRequestChangesQuery>[0];
    this.changesQuery = createMergeRequestChangesQuery(diffQueryOptions);
    this.diffStatsQuery = createMergeRequestDiffStatsQuery(diffQueryOptions);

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
  private get scope(): string {
    const mr = this.options.params();
    const connection = this.options.globals.stores.settings.activeConnection;
    return mr && connection
      ? JSON.stringify([
          connection.id,
          connection.gitlabUrl,
          connection.credentialsRevision ?? null,
          mr.project.id,
          mr.mergeRequestIid,
        ])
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
    return !this.selectedVersion && !this.options.getRequestedVersionId?.();
  }

  @computed private get currentReviewDiff(): ReviewDiffSnapshot | null {
    const snapshot = this.changesQuery.data;
    if (!snapshot || !this.revision) return null;
    const version = this.selectedVersion;
    const refs = this.options.getMergeRequestDetail()?.diff_refs;
    return {
      ...snapshot,
      revision: this.revision,
      scope: this.scope,
      headRef: version ? version.head_commit_sha : refs?.head_sha,
      baseRef: version
        ? version.base_commit_sha || version.start_commit_sha
        : refs?.base_sha || refs?.start_sha,
    };
  }

  @computed get reviewDiff() {
    const current = this.currentReviewDiff;
    const previous = this.previousLatestDiff;
    // Keep the complete readable diff until the new revision can replace it.
    // The underlying queries still expose only current data to review actions.
    return this.isLatestSelected &&
      !current?.complete &&
      previous?.scope === this.scope &&
      previous.revision !== this.revision
      ? previous
      : current;
  }

  @computed
  get revision(): string {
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
    return this.changesQuery.data?.changes ?? null;
  }

  @computed
  get diffStats() {
    const stats = this.diffStatsQuery.data;
    if (stats) return stats;

    const changes = this.changes;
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

  @computed
  get isLoading() {
    return (
      isOnline() &&
      this.changes === null &&
      (this.changesQuery.isPending || this.changesQuery.isFetching)
    );
  }

  @computed
  get errorMessage() {
    if (!isOnline() && this.changes === null)
      return t('connection.diffNotCached');
    const error = this.changesQuery.error;
    if (!error) {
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

  @actionBound
  async loadFileContent(filePath: string, ref: string, priority = false) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      throw new LocalizedError('review.noRepositorySelected');
    }

    return queryClient.ensureQueryData({
      queryKey: [
        'merge-request-file',
        ...gitlabConnectionKey(connection),
        mr.project.id,
        ref,
        filePath,
        'Content',
      ],
      queryFn: () =>
        gitlabApi.getRepositoryFileContent(
          connection,
          mr.project.id,
          filePath,
          ref,
          this.options.abortSignal,
          priority,
        ),
    });
  }

  @actionBound
  async loadFileImage(filePath: string, ref: string, signal: AbortSignal) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();

    if (!connection || !mr) {
      throw new LocalizedError('review.noRepositorySelected');
    }

    return queryClient.ensureQueryData({
      queryKey: [
        'merge-request-file',
        ...gitlabConnectionKey(connection),
        mr.project.id,
        ref,
        filePath,
        'Image',
      ],
      queryFn: () =>
        gitlabApi.getRepositoryFileImage(
          connection,
          mr.project.id,
          filePath,
          ref,
          AbortSignal.any([signal, this.options.abortSignal]),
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
