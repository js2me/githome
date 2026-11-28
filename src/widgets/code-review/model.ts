import { reaction } from 'mobx';
import { ActiveDiffFile } from '@/shared/lib/diff/navigation/active-diff-file';
import { VM } from '@/shared/lib/view-models/vm';
import type { CodeReviewProps } from './index';

export class CodeReviewVM extends VM<CodeReviewProps> {
  private readonly localNavigation = new ActiveDiffFile();

  get navigation() {
    return this.payload.navigation ?? this.localNavigation;
  }

  willMount() {
    reaction(
      () => (this.payload.navigation ? null : this.payload.diff?.changes),
      (changes) => this.localNavigation.track(changes ?? []),
      { signal: this.unmountSignal, fireImmediately: true },
    );
  }

  willUnmount() {
    this.localNavigation.dispose();
  }
}
