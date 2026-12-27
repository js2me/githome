import { actionBound, observable } from '@xmob/core';

export class AutoReviewMode {
  constructor(private readonly state = observable({ enabled: false })) {}

  get enabled() {
    return this.state.enabled;
  }

  @actionBound toggle() {
    this.state.enabled = !this.enabled;
  }

  @actionBound reset() {
    this.state.enabled = false;
  }
}
