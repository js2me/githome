import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type {
  CreateDiffCommentInput,
  ReviewImagePoint,
  ReviewNotePosition,
} from '@/shared/api/forge/review-contracts';
import {
  imageAnchor,
  validImagePoint,
} from '@/shared/lib/diff/images/position';
import { type MessageKey, t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { FileGitDiff } from '../file-git-diff';

export interface ImageReviewContext {
  start?: string | null;
  validate?: (signal: AbortSignal) => Promise<boolean>;
  drafts: readonly { id: number; position?: ReviewNotePosition | null }[];
  openDraft: (id: number) => void;
}

export interface ImagePin {
  point: ReviewImagePoint;
  number: number;
  id: string;
  draft?: boolean;
  resolved?: boolean;
}

export interface ImageAnnotations {
  size: Pick<ReviewImagePoint, 'width' | 'height'>;
  pins: ImagePin[];
  selected?: ReviewImagePoint;
  canCreate: boolean;
  choosing: boolean;
  choose: () => void;
  place: (point: ReviewImagePoint) => void;
  reveal: (id: string) => void;
}

export class ImageDiscussions {
  @observable accessor choosing = false;
  @observable accessor sending = false;
  @observableRef accessor expanded = new Set<string>();
  @observableRef private accessor failure: MessageKey | undefined;
  private container?: HTMLDivElement;
  private request?: AbortController;

  constructor(private readonly file: FileGitDiff) {}

  get review() {
    return this.file.parent.payload.imageReview;
  }

  private get image() {
    const preview = this.file.images?.after;
    return preview?.status === 'ready' ? preview : undefined;
  }

  private get revision() {
    const { baseRef, headRef, markdownScope, mergeRequestIid } =
      this.file.parent.payload;
    return JSON.stringify([
      markdownScope?.connection?.id,
      markdownScope?.connection?.credentialsRevision,
      markdownScope?.projectId,
      mergeRequestIid,
      baseRef,
      headRef,
      this.review?.start,
      this.file.fileKey,
    ]);
  }

  private point(position?: ReviewNotePosition | null) {
    const { baseRef, headRef } = this.file.parent.payload;
    return imageAnchor(
      position,
      this.file.change,
      { base: baseRef, head: headRef, start: this.review?.start },
      this.image,
    );
  }

  @computed get threads() {
    return this.file.meta.imageThreads.map((thread, index) => ({
      thread,
      number: index + 1,
      point: this.point(thread.notes.find((note) => note.position)?.position),
    }));
  }

  @computed get draftPins() {
    const pins: ImagePin[] = [];
    for (const note of this.review?.drafts ?? []) {
      const point = this.point(note.position);
      if (point)
        pins.push({
          point,
          number: pins.length + 1,
          id: `draft-${note.id}`,
          draft: true,
        });
    }
    return pins;
  }

  @computed get pins(): ImagePin[] {
    const pins = this.threads.flatMap(({ thread, point, number }) =>
      point
        ? [
            {
              point,
              number,
              id: thread.discussionId,
              resolved: thread.resolved,
            },
          ]
        : [],
    );
    return [...pins, ...this.draftPins];
  }

  @computed get selected() {
    const { imagePoint } = this.file.draft;
    return imagePoint && imagePoint.revision === this.revision
      ? imagePoint
      : undefined;
  }

  get draft() {
    return this.file.draft.imageComment;
  }

  get canCreate() {
    const { payload } = this.file.parent;
    return !!(
      isOnline() &&
      this.image &&
      !this.file.change.deleted_file &&
      payload.canComment &&
      payload.baseRef &&
      payload.headRef &&
      this.review?.start &&
      this.review.validate
    );
  }

  get blocked() {
    const { payload } = this.file.parent;
    return (
      this.sending ||
      payload.isSubmittingComment ||
      !!payload.draftReview?.saving
    );
  }

  @computed get annotations(): ImageAnnotations | undefined {
    if (!this.review || !this.image) return undefined;
    return {
      size: { width: this.image.width, height: this.image.height },
      pins: this.pins,
      selected: this.selected,
      canCreate: this.canCreate && !this.blocked,
      choosing: this.choosing && this.canCreate && !this.blocked,
      choose: this.choose,
      place: this.place,
      reveal: this.reveal,
    };
  }

  @computed get error() {
    if (!isOnline()) return t('connection.offline');
    if (this.failure) return t(this.failure);
    if (!this.canCreate) return t('diff.imagePointChanged');
    return null;
  }

  attach = (element: HTMLDivElement | null) => {
    this.container = element ?? undefined;
  };

  private focus(selector: string) {
    requestAnimationFrame(() => {
      const element = this.container?.querySelector<HTMLElement>(selector);
      if (!element?.isConnected) return;
      element.focus({ preventScroll: true });
      element.scrollIntoView({ block: 'nearest' });
    });
  }

  private focusSaved(
    point: ReviewImagePoint,
    previous: Set<string>,
    draft: boolean,
  ) {
    requestAnimationFrame(() => {
      const card = this.container?.closest('article[data-nav-path]');
      if (!card?.isConnected || this.file.parent.unmountSignal.aborted) return;
      const pin = this.pins.find(
        (item) =>
          !previous.has(item.id) &&
          !!item.draft === draft &&
          item.point.x === point.x &&
          item.point.y === point.y,
      );
      if (!pin) return;
      const button = card.querySelector<HTMLButtonElement>(
        `[data-image-pin="${CSS.escape(pin.id)}"]`,
      );
      if (!button) return;
      button.focus({ preventScroll: true });
      const rect = button.getBoundingClientRect();
      const header = card
        .querySelector(':scope > header')
        ?.getBoundingClientRect();
      if (rect.top < (header?.bottom ?? 0) || rect.bottom > window.innerHeight)
        button.scrollIntoView({ block: 'center' });
    });
  }

  @actionBound reveal(id: string) {
    const pin = this.pins.find((pin) => pin.id === id);
    if (!pin) return;
    this.file.images?.close();
    if (pin.draft) {
      this.review?.openDraft(Number(pin.id.slice('draft-'.length)));
      return;
    }
    this.expanded = new Set([...this.expanded, id]);
    this.focus(`[data-image-thread="${CSS.escape(id)}"]`);
  }

  @actionBound toggleThread(id: string) {
    const current = new Set(this.expanded);
    if (current.has(id)) current.delete(id);
    else current.add(id);
    this.expanded = current;
  }

  @actionBound choose() {
    if (this.canCreate && !this.blocked) this.choosing = !this.choosing;
  }

  @actionBound place(point: ReviewImagePoint) {
    if (
      !this.choosing ||
      !this.canCreate ||
      this.blocked ||
      !validImagePoint(point) ||
      !this.image ||
      this.image.width !== point.width ||
      this.image.height !== point.height
    )
      return;
    this.file.images?.close();
    this.choosing = false;
    this.failure = undefined;
    this.file.draft.imagePoint = { ...point, revision: this.revision };
    this.focus('[data-review-draft="image"] textarea');
  }

  @actionBound setBody(body: string) {
    this.failure = undefined;
    this.draft.body = body;
  }

  @actionBound cancel() {
    if (this.blocked) return;
    this.file.draft.imagePoint = null;
    this.draft.body = '';
    this.failure = undefined;
    this.choosing = false;
  }

  @actionBound async submit(
    body: string,
    saveDraft?: (input: CreateDiffCommentInput) => Promise<boolean>,
  ) {
    const selected = this.selected;
    const validate = this.review?.validate;
    const { parent, change } = this.file;
    if (
      !body.trim() ||
      this.blocked ||
      !this.canCreate ||
      !selected ||
      !validate ||
      (saveDraft && !parent.payload.draftReview?.available)
    )
      return;
    const controller = new AbortController();
    this.request = controller;
    const signal = AbortSignal.any([controller.signal, parent.unmountSignal]);
    this.sending = true;
    this.failure = undefined;
    try {
      const verified = await validate(signal);
      if (signal.aborted) return;
      if (
        !verified ||
        !this.canCreate ||
        selected !== this.selected ||
        this.image?.width !== selected.width ||
        this.image?.height !== selected.height ||
        parent.payload.isSubmittingComment ||
        parent.payload.draftReview?.saving
      ) {
        runInAction(() => {
          this.failure = 'diff.imagePointChanged';
        });
        return;
      }
      const { x, y, width, height } = selected;
      const input: CreateDiffCommentInput = {
        body,
        oldPath: change.old_path,
        newPath: change.new_path,
        oldLine: null,
        newLine: null,
        image: { x, y, width, height },
      };
      const previous = new Set(this.pins.map((pin) => pin.id));
      const sent = await (saveDraft
        ? saveDraft(input)
        : this.file.comments.addComment(input, signal));
      if (signal.aborted) return;
      runInAction(() => {
        if (sent && selected === this.selected && this.draft.body === body) {
          this.file.draft.imagePoint = null;
          this.draft.body = '';
          this.focusSaved(selected, previous, !!saveDraft);
        } else if (!sent && !saveDraft)
          this.failure = 'review.couldNotPostTheComment';
      });
    } catch {
      if (!signal.aborted)
        runInAction(() => {
          this.failure = 'diff.imagePointVerifyFailed';
        });
    } finally {
      if (this.request === controller)
        runInAction(() => {
          this.sending = false;
          this.request = undefined;
        });
    }
  }

  @actionBound reset() {
    this.request?.abort();
    this.request = undefined;
    this.sending = false;
    this.choosing = false;
    this.failure = undefined;
    this.expanded = new Set();
  }
}
