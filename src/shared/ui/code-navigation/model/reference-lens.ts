import { actionBound, observableRef, reaction } from '@xmob/core';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';
import type { CodeNavigationVM } from './vm';

interface Payload {
  navigation: CodeNavigationVM;
  line: number;
  old: boolean;
}

export class ReferenceLensVM extends VM<Payload> {
  readonly marker = createRef<HTMLSpanElement>();
  @observableRef accessor path: string | undefined;
  private observer?: IntersectionObserver;

  get lenses() {
    const { navigation, old, line } = this.payload;
    return this.path ? navigation.lensesFor(this.path, old, line) : undefined;
  }

  willMount() {
    reaction(
      () =>
        [
          this.marker.current,
          this.payload.old,
          this.payload.navigation.payload.scope,
        ] as const,
      ([marker, old]) => this.observe(marker, old),
      { fireImmediately: true, signal: this.unmountSignal },
    );
  }

  @actionBound private observe(marker: HTMLSpanElement | null, old: boolean) {
    this.observer?.disconnect();
    const file = marker?.closest<HTMLElement>('[data-nav-path]');
    this.path = old ? file?.dataset.navOldPath : file?.dataset.navPath;
    if (!marker || !this.path) return;

    const { navigation } = this.payload;
    const path = this.path;
    const load = () => void navigation.loadLenses(path, old);
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return;
    }
    this.observer = new IntersectionObserver(([entry], observer) => {
      if (!entry?.isIntersecting || observer !== this.observer) return;
      observer.disconnect();
      load();
    });
    this.observer.observe(marker);
  }

  willUnmount() {
    this.observer?.disconnect();
  }
}
