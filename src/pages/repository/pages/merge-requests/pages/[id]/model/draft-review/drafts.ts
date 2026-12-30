import {
  actionBound,
  observable,
  observableRef,
  reaction,
  runInAction,
} from '@xmob/core';
import type { CreateDiffCommentInput } from '@/shared/api/forge/review-contracts';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabMergeRequestDC } from '@/shared/api/gitlab/data-contracts';
import { getMergeRequestDiscussions } from '@/shared/api/gitlab/endpoints/merge-requests/discussions/queries/get-merge-request-discussions';
import {
  changeDrafts,
  createDraft,
  type DraftChange,
  type DraftNote,
  type DraftTarget,
  type NewDraft,
  readDrafts,
  sameNote,
} from '@/shared/api/gitlab/endpoints/merge-requests/notes/drafts';
import { isDiscussionResolved } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { ReviewDecision } from './decision';

interface Options {
  target: () => DraftTarget | undefined;
  profileFailed?: () => boolean;
  refreshProfile?: () => Promise<void>;
  refs: () => GitLabMergeRequestDC['diff_refs'];
  canResolveReply?: (discussionId: string) => boolean;
  published: (target: DraftTarget) => void;
}

// A background profile refresh can fail while the author is typing. The query
// key already includes the connection and credential revision. Retain its last
// identity on a transient error, but block writes until GitLab verifies it.
export function draftAuthorId(profile: { data?: number; error: unknown }) {
  const error = profile.error;
  if (error instanceof GitLabApiError && [401, 403, 404].includes(error.status))
    return;
  return profile.data;
}

function retainedUnchanged(
  notes: readonly DraftNote[],
  retained: readonly DraftNote[] = [],
  unpublished = 0,
) {
  if (notes.length !== retained.length + unpublished) return false;
  const remaining = new Map(notes.map((note) => [note.id, note]));
  return retained.every((draft) => {
    const current = remaining.get(draft.id);
    return !!current && remaining.delete(draft.id) && sameNote(current, draft);
  });
}

export class DraftReview {
  @observableRef private accessor active: DraftTarget | undefined;
  @observableRef accessor notes: DraftNote[] = [];
  @observable accessor loading = false;
  @observable accessor saving = false;
  @observable accessor opened = false;
  initialDecision?: ReviewDecision;
  initialNoteId?: number;
  private openedCount = 0;
  @observable accessor justAdded = false;
  @observable private accessor ready = false;
  @observable private accessor unsupported = false;
  @observable private accessor addError: MessageKey | undefined;
  @observable accessor failure: MessageKey | undefined;
  @observable accessor message: MessageKey | undefined;
  @observable accessor decisionWithheld = false;
  @observableRef accessor unpublished = new Set<number>();
  private controller?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly options: Options) {}

  connect(signal: AbortSignal) {
    reaction(
      () => {
        const target = this.options.target();
        if (!target) return null;
        const { connection, projectId, iid, authorId, mergeRequestId } = target;
        return JSON.stringify([
          connection.id,
          connection.gitlabUrl,
          connection.credentialsRevision,
          projectId,
          iid,
          mergeRequestId,
          authorId,
        ]);
      },
      (key) => this.reset(key ? this.options.target() : undefined),
      { fireImmediately: true, signal },
    );
    // Keep the open editor and its unsent text across a network change.
    // A restored MR can mount offline without any server drafts in memory.
    reaction(
      isOnline,
      (online) => {
        if (
          online &&
          !this.unsupported &&
          !(
            this.opened &&
            (this.failure || this.message || this.unpublished.size)
          )
        )
          void this.reload();
      },
      { signal },
    );
    signal.addEventListener('abort', () => this.reset(), { once: true });
  }

  @actionBound private reset(target?: DraftTarget) {
    this.controller?.abort();
    clearTimeout(this.timer);
    this.controller = target ? new AbortController() : undefined;
    this.active = target;
    this.notes = [];
    this.unpublished = new Set();
    this.decisionWithheld = false;
    this.opened = false;
    this.initialDecision = undefined;
    this.initialNoteId = undefined;
    this.justAdded = false;
    this.saving = false;
    this.loading = false;
    this.ready = false;
    this.unsupported = false;
    this.failure = undefined;
    this.message = undefined;
    this.addError = undefined;
    if (target) void this.reload();
  }

  get supported() {
    return !!this.active && !this.unsupported;
  }

  get available() {
    return (
      isOnline() &&
      this.supported &&
      this.ready &&
      !this.options.profileFailed?.()
    );
  }

  get problem() {
    if (!isOnline()) return 'connection.offline';
    if (this.failure === 'draftReview.readAfterPublishFailed')
      return this.failure;
    return this.options.profileFailed?.()
      ? 'draftReview.profileFailed'
      : this.failure;
  }

  get error() {
    return this.addError ? t(this.addError) : '';
  }

  @actionBound clearError() {
    this.addError = undefined;
  }

  @actionBound open() {
    if (this.supported) this.show();
  }

  @actionBound openImage(id: number) {
    if (
      this.available &&
      this.notes.some(
        (note) => note.id === id && note.position?.position_type === 'image',
      )
    )
      this.show(undefined, true, id);
  }

  @actionBound private show(
    decision?: ReviewDecision,
    refresh = true,
    noteId?: number,
  ) {
    if (!this.active || this.saving || this.opened) return;
    this.openedCount++;
    this.initialDecision = decision;
    this.initialNoteId = noteId;
    this.opened = true;
    this.justAdded = false;
    if (refresh) void this.reload();
  }

  // A second client may have added drafts since this tab was opened. Never
  // publish them on a card click or fall through after dismissing the dialog.
  @actionBound async allowDirectDecision(decision: ReviewDecision) {
    if (
      !isOnline() ||
      !this.active ||
      this.opened ||
      this.loading ||
      this.saving
    )
      return false;
    if (!this.supported) return true;
    if (this.notes.length) {
      this.show(decision);
      return false;
    }
    const opened = this.openedCount;
    const signal = this.controller?.signal;
    await this.reload();
    if (signal?.aborted || opened !== this.openedCount || !decision.current())
      return false;
    if (this.available && !this.notes.length) return true;
    this.show(decision, false);
    return false;
  }

  @actionBound close() {
    if (this.saving) return;
    this.opened = false;
    this.initialDecision = undefined;
    this.initialNoteId = undefined;
  }

  @actionBound async reload() {
    const target = this.active;
    const signal = this.controller?.signal;
    if (!target || !signal || !isOnline() || this.saving || this.loading)
      return;
    this.loading = true;
    this.decisionWithheld = false;
    this.failure = this.message = undefined;
    try {
      if (this.options.profileFailed?.()) {
        await this.options.refreshProfile?.();
        if (signal.aborted || !isOnline() || this.options.profileFailed())
          return;
      }
      const notes = await readDrafts(target, signal);
      if (!signal.aborted)
        runInAction(() => {
          this.notes = notes;
          this.unpublished = new Set();
          this.ready = true;
          this.unsupported = false;
        });
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.ready = false;
          this.unsupported =
            error instanceof GitLabApiError &&
            [401, 403, 404].includes(error.status);
          if (this.unsupported) this.notes = [];
          this.failure = this.unsupported
            ? 'draftReview.unavailable'
            : 'draftReview.loadFailed';
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.loading = false;
        });
    }
  }

  @actionBound addGeneral(body: string) {
    return this.add({ body });
  }
  readonly viewReply = (discussionId: string) => {
    const note = this.notes.find((item) => item.discussion_id === discussionId);
    if (note) return () => this.show(undefined, true, note.id);
  };
  readonly canResolveReply = (discussionId: string) =>
    !!this.options.canResolveReply?.(discussionId);
  @actionBound addReply(discussionId: string, body: string, resolve = false) {
    if (
      !discussionId.trim() ||
      this.viewReply(discussionId) ||
      (resolve && !this.canResolveReply(discussionId))
    )
      return Promise.resolve(false);
    return this.add({ body, replyTo: discussionId, resolve });
  }
  @actionBound addDiff(input: CreateDiffCommentInput) {
    const refs = this.options.refs();
    if (!refs?.base_sha || !refs.start_sha || !refs.head_sha) {
      this.addError = 'review.cannotPostACommentWithoutDiffRefs';
      return Promise.resolve(false);
    }
    return this.add({
      input,
      refs: {
        base_sha: refs.base_sha,
        head_sha: refs.head_sha,
        start_sha: refs.start_sha,
      },
    });
  }

  private async add(input: NewDraft) {
    const target = this.active;
    const signal = this.controller?.signal;
    if (
      !target ||
      !signal ||
      !this.available ||
      this.saving ||
      this.loading ||
      this.opened
    )
      return false;
    this.saving = true;
    this.clearError();
    try {
      const note = await createDraft(target, input, signal);
      if (signal.aborted) return false;
      runInAction(() => {
        this.notes = [
          ...this.notes.filter((item) => item.id !== note.id),
          note,
        ];
        this.justAdded = true;
        clearTimeout(this.timer);
        this.timer = setTimeout(
          () =>
            runInAction(() => {
              this.justAdded = false;
            }),
          6000,
        );
      });
      return true;
    } catch {
      if (!signal.aborted)
        runInAction(() => {
          this.addError = 'draftReview.addFailed';
        });
      return false;
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.saving = false;
        });
    }
  }

  private async finishReview(
    decision: ReviewDecision,
    signal: AbortSignal,
    standalone = false,
  ) {
    // GitLab may accept comments and reject a decision. Preserve the fact
    // that publication succeeded and do not send the comments a second time.
    // The reviewed endpoint always checks the version and the reviewer
    // inside apply, immediately before the POST with an empty ID list.
    const verified =
      decision.kind === 'reviewed' ||
      (await decision.verify(signal).catch(() => false));
    if (signal.aborted) return;
    const sent =
      verified &&
      decision.current() &&
      (await decision.apply(signal).catch(() => false));
    if (signal.aborted) return;
    runInAction(() => {
      this.message = sent
        ? decision.kind === 'approve'
          ? 'draftReview.approved'
          : decision.kind === 'reviewed'
            ? 'draftReview.markedReviewed'
            : 'draftReview.requested'
        : undefined;
      if (!sent)
        this.failure = standalone
          ? 'draftReview.completionFailed'
          : verified
            ? 'draftReview.decisionFailed'
            : 'draftReview.decisionSkipped';
    });
  }

  private async confirmResolved(
    target: DraftTarget,
    change: DraftChange,
    remaining: readonly DraftNote[],
    signal: AbortSignal,
  ) {
    if (change.type !== 'publishAll' && change.type !== 'publish') return true;
    const submitted =
      change.type === 'publishAll' ? change.originals : [change.original];
    const pending = new Set(remaining.map((note) => note.id));
    const expected = submitted.filter(
      (note) => note.resolve_discussion && !pending.has(note.id),
    );
    if (!expected.length) return true;
    // Publication may succeed after the author has lost permission to
    // resolve the thread. In that case GitLab leaves the discussion open.
    try {
      const threads = await getMergeRequestDiscussions(
        target.connection,
        { id: target.projectId },
        target.iid,
        signal,
      );
      const resolved = new Set(
        threads.filter(isDiscussionResolved).map((item) => item.id),
      );
      return expected.every(
        (note) => !!note.discussion_id && resolved.has(note.discussion_id),
      );
    } catch {
      return false;
    }
  }

  private async completeWithoutComments(
    target: DraftTarget,
    retained: readonly DraftNote[] | undefined,
    decision: ReviewDecision,
    signal: AbortSignal,
  ) {
    const fresh = await readDrafts(target, signal);
    if (signal.aborted) return false;
    if (!retainedUnchanged(fresh, retained))
      throw new LocalizedError('draftReview.changed');
    await this.finishReview(decision, signal, true);
    if (!signal.aborted) this.options.published(target);
    return !signal.aborted;
  }

  @actionBound async change(change: DraftChange, decision?: ReviewDecision) {
    const target = this.active;
    const signal = this.controller?.signal;
    if (
      !target ||
      !signal ||
      !this.available ||
      this.saving ||
      this.loading ||
      !this.opened ||
      (decision && change.type !== 'publishAll')
    )
      return false;
    this.saving = true;
    this.decisionWithheld = false;
    this.message = this.failure = undefined;
    const publish = change.type === 'publishAll' || change.type === 'publish';
    try {
      if (
        change.type === 'publishAll' &&
        decision?.kind === 'reviewed' &&
        !change.originals.length &&
        !change.summary.trim()
      ) {
        return await this.completeWithoutComments(
          target,
          change.retained,
          decision,
          signal,
        );
      }
      if (decision && !(await decision.verify(signal).catch(() => false))) {
        if (!signal.aborted)
          runInAction(() => {
            this.failure = 'draftReview.revisionChanged';
          });
        return false;
      }
      if (signal.aborted) return false;
      const notes = await changeDrafts(target, change, signal);
      if (signal.aborted) return false;
      const resolved = await this.confirmResolved(
        target,
        change,
        notes,
        signal,
      );
      if (signal.aborted) return false;
      runInAction(() => {
        this.notes = notes;
        const tracked = publish
          ? new Set(
              change.type === 'publishAll'
                ? change.originals.map((note) => note.id)
                : [change.original.id],
            )
          : this.unpublished;
        this.unpublished = new Set(
          notes.filter((note) => tracked.has(note.id)).map((note) => note.id),
        );
        if (
          change.type === 'publishAll' &&
          !retainedUnchanged(notes, change.retained, this.unpublished.size)
        )
          this.failure = 'draftReview.remainingChanged';
        if (!resolved) this.failure = 'draftReview.resolutionFailed';
        this.decisionWithheld =
          !!decision && (this.unpublished.size > 0 || !!this.failure);
        this.message = publish
          ? this.unpublished.size || decision || this.failure
            ? undefined
            : 'draftReview.published'
          : change.type === 'edit'
            ? 'draftReview.saved'
            : 'draftReview.deleted';
      });
      if (decision && !this.decisionWithheld)
        await this.finishReview(decision, signal);
      if (publish && !signal.aborted) this.options.published(target);
      return true;
    } catch (error) {
      if (signal.aborted) return false;
      const key = error instanceof LocalizedError ? error.key : undefined;
      const stale = key === 'draftReview.changed';
      const sent = publish && key === 'draftReview.readAfterPublishFailed';
      runInAction(() => {
        if (sent) {
          this.failure = 'draftReview.readAfterPublishFailed';
          this.decisionWithheld = !!decision;
          this.unpublished = new Set();
        } else {
          this.failure = stale
            ? 'draftReview.changed'
            : publish
              ? 'draftReview.publishFailed'
              : 'draftReview.changeFailed';
        }
        // GitLab may have applied some or all of the review before an error.
        // Never send it again from the same snapshot.
        if (stale || publish) this.ready = false;
      });
      if (publish && !stale) this.options.published(target);
      // The dialog must clear an already submitted summary even if the GET
      // that verifies the remaining drafts failed.
      return sent;
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.saving = false;
        });
    }
  }
}
