import type { ReactNode } from 'react';
import { createRef } from 'yummies/mobx';
import { VM } from '@/shared/lib/view-models/vm';
import type { MobileFilesPane } from './mobile-files-pane';

interface ReviewWorkspaceFrameProps {
  mobileFiles: MobileFilesPane;
  sidebar: ReactNode;
  header: ReactNode;
  panels: ReactNode;
  overview: ReactNode;
  review?: ReactNode;
  context: ReactNode;
  changes: ReactNode;
  onAttach: (node: HTMLDivElement | null) => void;
}

export class ReviewWorkspaceFrameVM extends VM<ReviewWorkspaceFrameProps> {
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
    },
  });
}
