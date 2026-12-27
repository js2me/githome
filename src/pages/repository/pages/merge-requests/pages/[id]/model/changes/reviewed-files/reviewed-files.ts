import { actionBound, computed, observable, reaction } from '@xmob/core';
import {
  type GitLabMergeRequestChangeDC,
  type GitLabNoteDC,
  gitlabApi,
} from '@/shared/api/gitlab';
import { normalizeGitlabBaseUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import {
  getFileReviewFingerprint,
  getReviewedFilePath,
} from '@/shared/lib/reviewed-files/fingerprint';
import { getReviewMessage } from '@/shared/lib/reviewed-files/message-settings';
import {
  compareDiscussionCursors,
  mergeReviewActivity,
  type ReviewActivity,
  readReviewedFiles,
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
const workspaceBatches = new WeakMap<
  Globals,
  ReturnType<typeof createBatches>
>();

export class ReviewedFiles {
  private readonly batches;

  constructor(
    private readonly info: MrInfoModel,
    private readonly options: MrInfoModelParams,
  ) {
    const { globals } = options;
    this.batches = workspaceBatches.get(globals) ?? createBatches();
    workspaceBatches.set(globals, this.batches);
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
    return connection && mr
      ? JSON.stringify([
          connection.id,
          connection.gitlabUrl,
          connection.credentialsRevision,
          mr.project.id,
          mr.mergeRequestIid,
          this.info.currentUserId,
        ])
      : '';
  }

  @computed
  private get serverNote() {
    return findReviewedFilesNote(
      this.info.mergeRequestDiscussions ?? [],
      this.info.currentUserId,
    );
  }

  @computed
  private get batch() {
    return this.batches.get(this.scope);
  }

  @computed
  private get note() {
    return this.batch?.note ?? this.serverNote;
  }

  @computed
  get files() {
    const files = this.note && readReviewedFiles(this.note.body);
    return new Map((files || []).map((file) => [file.path, file]));
  }

  @computed
  get isReady() {
    const discussions = this.info.mergeRequestDiscussionsQuery;
    return Boolean(
      isOnline() &&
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
    const saved = this.note && readReviewNote(this.note.body)?.activity;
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
  saveActivity(activity: ReviewActivity) {
    const current = this.activity;
    const merged = mergeReviewActivity(current, activity);
    if (merged.openedAt === current.openedAt && merged.seen === current.seen)
      return;

    const writer = this.getWriter();
    if (writer) writer.batch.enqueueActivity(activity, writer.context);
  }

  pendingStatus(path: string, head: string, base: string | null) {
    const change = this.batch?.pending.get(path);
    return change?.head === head && change.base === base
      ? change.reviewed
      : undefined;
  }

  @computed
  get error() {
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
    if (!head) return;
    const writer = this.getWriter();
    if (!writer) return;

    const path = getReviewedFilePath(change);
    // Accepted clicks should still save when the MR page is closed.
    const file = reviewed
      ? Promise.resolve(
          knownFingerprint ??
            this.fingerprint(change, head, base, new AbortController().signal),
        ).then((fingerprint) => ({ path, commit: head, fingerprint }))
      : Promise.resolve(null);
    writer.batch.enqueue(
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
      writer.context,
    );
  }

  private getWriter() {
    const connection = this.options.globals.stores.settings.activeConnection;
    const mr = this.options.params();
    const scope = this.scope;
    const userId = this.info.currentUserId;
    if (!connection || !mr || userId === null || !this.isReady) return;

    const batch = this.batch ?? new ReviewSaveBatch<GitLabNoteDC>();
    if (!this.batch) this.batches.set(scope, batch);
    const initialNote = this.note;
    return {
      batch,
      context: {
        readNote: () =>
          this.scope === scope ? this.note : (batch.note ?? initialNote),
        getMessage: getReviewMessage,
        lookup: {
          key: JSON.stringify([
            'githome-reviewed-files',
            normalizeGitlabBaseUrl(connection.gitlabUrl),
            mr.project.id,
            mr.mergeRequestIid,
            userId,
          ]),
          find: async () =>
            findReviewedFilesNote(
              await gitlabApi.getMergeRequestDiscussions(
                connection,
                mr.project,
                mr.mergeRequestIid,
              ),
              userId,
            ),
        },
        saveNote: (body: string, id?: number) =>
          gitlabApi.saveMergeRequestNote(
            connection,
            mr.project.id,
            mr.mergeRequestIid,
            body,
            id,
          ),
        onSaved: () => {
          if (this.scope === scope) {
            void this.info.mergeRequestDiscussionsQuery
              .invalidate()
              .catch(() => undefined);
          }
        },
      },
    };
  }
}
