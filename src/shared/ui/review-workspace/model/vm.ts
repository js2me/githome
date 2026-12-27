import { actionBound, observable } from '@xmob/core';
import type { JSX } from 'solid-js';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';
import type { MobileFilesPane } from './mobile-files-pane';

interface ReviewWorkspaceFrameProps {
  mobileFiles: MobileFilesPane;
  sidebar: JSX.Element;
  header: JSX.Element;
  panels: JSX.Element;
  overview: JSX.Element;
  review?: JSX.Element;
  context: JSX.Element;
  changes: JSX.Element;
  onAttach: (node: HTMLDivElement | null) => void;
}
export class ReviewWorkspaceFrameVM extends VM<ReviewWorkspaceFrameProps> {
  @observable
  accessor showBackToTop = false;
  readonly workspace = createRef<HTMLDivElement>({
    onChange: (element, previous) => {
      previous?.ownerDocument.documentElement.removeAttribute(
        'data-review-workspace',
      );
      element?.ownerDocument.documentElement.setAttribute(
        'data-review-workspace',
        '',
      );
      this.payload.onAttach(element);
      if (previous) window.removeEventListener('scroll', this.updateBackToTop);
      if (element) {
        this.updateBackToTop();
        window.addEventListener('scroll', this.updateBackToTop, {
          passive: true,
        });
      }
    },
  });
  @actionBound
  private updateBackToTop() {
    this.showBackToTop = window.scrollY > 320;
  }
  readonly backToTop = () =>
    window.scrollTo({
      top: 0,
      behavior: 'instant',
    });
}
