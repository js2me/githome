import { actionBound, observable } from 'mobx';

export class AutoReviewMode {
  @observable accessor enabled = false;

  @actionBound toggle() {
    this.enabled = !this.enabled;
  }

  @actionBound reset() {
    this.enabled = false;
  }
}
