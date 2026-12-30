import { actionBound, computed, observable, reaction } from '@xmob/core';
import {
  type GitLabMergeRequestChangeDC,
  type GitLabNoteDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import {
  getFileReviewFingerprint,
  getReviewedFilePath,
} from '@/shared/lib/reviewed-files/fingerprint';
import { readLocalReview } from '@/shared/lib/reviewed-files/gitlab/local';
import { LocalReviewWrites } from '@/shared/lib/reviewed-files/gitlab/local-writes';
import {
  reviewSyncEnabled,
  reviewSyncSignal,
} from '@/shared/lib/reviewed-files/gitlab/privacy';
import { getReviewMessage } from '@/shared/lib/reviewed-files/message-settings';
import {
  compareDiscussionCursors,
  mergeReviewActivity,
  type ReviewActivity,
  readReviewNote,
} from '@/shared/lib/reviewed-files/note';
import { ReviewSaveBatch } from '@/shared/lib/reviewed-files/save-batch';
import type { Globals } from '@/shared/model/globals';
import type { MrInfoModel, MrInfoModelParams } from '../../mr-info';
import {
  getDiscussionCursor,
  getDiscussionScrollTarget,
} from './discussion-cursor';
import { findReviewedFilesNote } from './reviewed-files-note';

const createBatches = () =>
  observable.map<string, ReviewSaveBatch<GitLabNoteDC>>(undefined, {
    deep: false,
  });
type BatchesByConsent = WeakMap<AbortSignal, ReturnType<typeof createBatches>>;
const workspaceBatches = new WeakMap<Globals, BatchesByConsent>();
const workspaceLocalWrites = new WeakMap<Globals, LocalReviewWrites>();

export class ReviewedFiles {
  private readonly batches: BatchesByConsent;
  private readonly local: LocalReviewWrites;

  constructor(
    private readonly info: MrInfoModel,
    private readonly options: MrInfoModelParams,
  ) {
    const { globals } = options;
    this.batches = workspaceBatches.get(globals) ?? new WeakMap();
    workspaceBatches.set(globals, this.batches);
    this.local = workspaceLocalWrites.get(globals) ?? new LocalReviewWrites();
    workspaceLocalWrites.set(globals, this.local);
    reaction(
      () => [this.serverNote, this.batch, this.batch?.note] as const,
      ([server, batch, pending]) => {
        if (
          server &&
          batch &&
          pending &&
          (server.id > pending.id ||
            (server.id === pending.id &&
              (server.body === pending.body ||
                server.updated_at > pending.updated_at)))
        ) {
          batch.note = undefined;
        }
      },
      { signal: options.abortSignal },
    );
  }

  @computed
  private get scope() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    return connection && mr && this.info.currentUserId !== null
      ? JSON.stringify([
          ...gitlabConnectionKey(connection),
          mr.project.id,
          mr.mergeRequestIid,
          this.info.currentUserId,
        ])
      : '';
  }

  @computed get syncSignal() {
    const connection = this.options.globals.stores.settings.activeConnection;
    return connection ? reviewSyncSignal(connection) : undefined;
  }

  @computed
  private get serverNote() {
    return findReviewedFilesNote(
      this.info.mergeRequestDiscussions ?? [],
      this.info.currentUserId,
    );
  }

  @computed
  private get activeBatches() {
    const signal = this.syncSignal;
    if (!signal || signal.aborted) return undefined;
    const existing = this.batches.get(signal);
    if (existing) return existing;
    const batches = createBatches();
    this.batches.set(signal, batches);
    return batches;
  }

  @computed
  private get batch() {
    return this.activeBatches?.get(this.scope);
  }

  @computed
  private get note() {
    return this.batch?.note ?? this.serverNote;
  }

  @computed private get progress() {
    // Seed a local record from the user's previous note only on a fresh device.
    // A cleared local mark must not be resurrected by the old comment.
    if (!this.syncSignal) {
      const saved = readLocalReview(this.scope);
      if (saved) return saved;
    }
    return this.note
      ? (readReviewNote(this.note.body) ?? undefined)
      : undefined;
  }

  @computed
  get files() {
    return new Map(this.progress?.files.map((file) => [file.path, file]));
  }

  @computed
  get isReady() {
    const discussions = this.info.mergeRequestDiscussionsQuery;
    return Boolean(
      (!this.syncSignal || isOnline()) &&
        this.scope &&
        this.info.currentUserId !== null &&
        discussions.data &&
        !discussions.hasNextPage &&
        !discussions.error,
    );
  }

  @computed
  get discussionCursor() {
    const userId = this.info.currentUserId;
    return userId === null
      ? undefined
      : getDiscussionCursor(this.info.mergeRequestDiscussions ?? [], userId);
  }

  @computed
  private get activity() {
    const saved = this.progress?.activity;
    return mergeReviewActivity(saved, this.batch?.pendingActivity);
  }

  @computed
  get hasUnreadDiscussion() {
    const cursor = this.discussionCursor;
    return Boolean(
      this.isReady &&
        cursor &&
        compareDiscussionCursors(cursor, this.activity.seen) > 0,
    );
  }

  getDiscussionScrollTarget() {
    return getDiscussionScrollTarget(
      this.info.mergeRequestDiscussions ?? [],
      this.info.currentUserId,
      this.activity.seen,
    );
  }

  @actionBound
  saveActivity(activity: ReviewActivity, openedWith?: AbortSignal) {
    // Enabling sync halfway through reading an MR must not publish the time
    // it was opened or the previous local read cursor.
    if (!this.isReady || (this.syncSignal && this.syncSignal !== openedWith))
      return;
    const current = this.activity;
    const merged = mergeReviewActivity(current, activity);
    if (merged.openedAt === current.openedAt && merged.seen === current.seen)
      return;

    if (!this.syncSignal) {
      const target = this.localTarget();
      if (target) this.local.saveActivity(target, activity);
      return;
    }
    const writer = this.getWriter();
    if (writer) writer.batch.enqueueActivity(activity, writer.context);
  }

  pendingStatus(path: string, head: string, base: string | null) {
    const change = this.syncSignal
      ? this.batch?.pending.get(path)
      : this.local.getPending(this.scope, path);
    return change?.head === head && change.base === base
      ? change.reviewed
      : undefined;
  }

  @computed
  get error() {
    if (!this.syncSignal)
      return this.local.failure?.scope === this.scope
        ? this.local.failure
        : null;
    const failure = this.batch?.failure;
    return failure ? { ...failure, message: failure.error.message } : null;
  }

  @actionBound
  fingerprint(
    change: GitLabMergeRequestChangeDC,
    head: string,
    base: string | null,
    signal: AbortSignal,
  ) {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    const sourceProjectId =
      this.info.mergeRequestDetail?.source_project_id ??
      (mr ? mr.project.id : undefined);
    return getFileReviewFingerprint(change, (side, path) => {
      const ref = side === 'old' ? base : head;
      if (!connection || !mr || !ref || !sourceProjectId) {
        throw new LocalizedError('review.fileVersionIsUnavailable');
      }

      return gitlabApi.getRepositoryFileBlobId(
        connection,
        side === 'old' ? mr.project.id : sourceProjectId,
        path,
        ref,
        signal,
      );
    });
  }

  @actionBound
  setReviewed(
    change: GitLabMergeRequestChangeDC,
    head: string,
    base: string | null,
    reviewed: boolean,
    knownFingerprint?: string,
  ) {
    if (!head || !this.isReady) return;
    const target = this.syncSignal ? undefined : this.localTarget();
    const writer = target ? undefined : this.getWriter();
    if (!target && !writer) return;

    const path = getReviewedFilePath(change);
    // Accepted clicks should still save when the MR page is closed.
    const file = reviewed
      ? Promise.resolve(
          knownFingerprint ??
            this.fingerprint(change, head, base, new AbortController().signal),
        ).then((fingerprint) => ({ path, commit: head, fingerprint }))
      : Promise.resolve(null);
    if (target) {
      void this.local.enqueue(target, path, { head, base, reviewed, file });
      return;
    }
    writer!.batch.enqueue(
      path,
      {
        reviewed,
        head,
        base,
        file: file.then(
          (value) => ({ status: 'fulfilled', value }),
          (reason: unknown) => ({ status: 'rejected', reason }),
        ),
      },
      writer!.context,
    );
  }

  private localTarget() {
    const { settings } = this.options.globals.stores;
    const connection = settings.activeConnection;
    const scope = this.scope;
    if (!connection || !scope) return;
    const [id, url, revision] = gitlabConnectionKey(connection);
    return {
      scope,
      initial: this.progress,
      registered: () =>
        settings.connections.some(
          (item) =>
            item.id === id &&
            item.gitlabUrl === url &&
            (item.credentialsRevision ?? null) === revision,
        ),
    };
  }

  private getWriter() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    const scope = this.scope;
    const userId = this.info.currentUserId;
    const signal = this.syncSignal;
    if (
      !connection ||
      !mr ||
      userId === null ||
      !this.isReady ||
      !signal ||
      signal.aborted
    )
      return;

    const batch = this.batch ?? new ReviewSaveBatch<GitLabNoteDC>();
    if (!this.batch) this.activeBatches?.set(scope, batch);
    const initialNote = this.note;
    return {
      batch,
      context: {
        readNote: () =>
          this.scope === scope && this.syncSignal === signal
            ? this.note
            : (batch.note ?? initialNote),
        getMessage: getReviewMessage,
        lookup: {
          key: JSON.stringify([
            'githome-reviewed-files',
            normalizeGitlabBaseUrl(connection.gitlabUrl),
            mr.project.id,
            mr.mergeRequestIid,
            userId,
          ]),
          find: async () => {
            signal.throwIfAborted();
            return findReviewedFilesNote(
              await gitlabApi.getMergeRequestDiscussions(
                connection,
                mr.project,
                mr.mergeRequestIid,
                signal,
              ),
              userId,
            );
          },
        },
        saveNote: (body: string, id?: number) => {
          signal.throwIfAborted();
          if (!reviewSyncEnabled(connection))
            throw new LocalizedError('review.couldNotSaveTheViewedStatus');
          return gitlabApi.saveMergeRequestNote(
            connection,
            mr.project.id,
            mr.mergeRequestIid,
            body,
            id,
            signal,
          );
        },
        onSaved: () => {
          if (
            this.scope === scope &&
            this.syncSignal === signal &&
            !signal.aborted
          ) {
            void this.info.mergeRequestDiscussionsQuery
              .invalidate()
              .catch(() => undefined);
          }
        },
      },
    };
  }
}
