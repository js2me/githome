import { observable, observableRef } from 'mobx';
import type { DiffLineSelection } from '../diff-line-selection';

export class FileReviewDraft {
  @observable accessor fileOpen = false;
  @observable accessor fileBody = '';
  @observable accessor lineBody = '';
  @observableRef accessor lineSelection: DiffLineSelection | null = null;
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
