import { computed, observable, observableRef } from '@xmob/core';
import type { ReviewImagePoint } from '@/shared/api/forge/review-contracts';
import type { DiffLineSelection } from '../diff-line-selection';

export class CommentDraft {
  @observable accessor body = '';

  @computed get hasBody() {
    return Boolean(this.body.trim());
  }
}

export class FileReviewDraft {
  @observable accessor fileOpen = false;
  @observableRef accessor lineSelection: DiffLineSelection | null = null;
  readonly fileComment = new CommentDraft();
  readonly lineComment = new CommentDraft();
  @observableRef accessor imagePoint:
    | (ReviewImagePoint & { revision: string })
    | null = null;
  readonly imageComment = new CommentDraft();
}

export class ReviewDiffDrafts {
  private readonly files = new Map<string, FileReviewDraft>();

  file(key: string) {
    let draft = this.files.get(key);
    if (!draft) {
      draft = new FileReviewDraft();
      this.files.set(key, draft);
    }
    return draft;
  }
}
