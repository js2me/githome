import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import type { MobileFilesPane } from './model/mobile-files-pane';
import './review-workspace.css';

export function ReviewWorkspaceFrame({
  mobileFiles,
  sidebar,
  header,
  panels,
  overview,
  context,
  changes,
  onAttach,
}: {
  mobileFiles: MobileFilesPane;
  sidebar: ReactNode;
  header: ReactNode;
  panels: ReactNode;
  overview: ReactNode;
  context: ReactNode;
  changes: ReactNode;
  onAttach: (node: HTMLDivElement | null) => void;
}) {
  return (
    <div
      className="mr-overview-workspace"
      ref={onAttach}
      onTouchStart={mobileFiles.onTouchStart}
      onTouchEnd={mobileFiles.onTouchEnd}
      onTouchCancel={mobileFiles.onTouchCancel}
    >
      {sidebar}
      <div className="mr-overview-body">
        {header}
        {panels}
        <div className="mr-overview-content">{overview}</div>
      </div>
      <aside className="mr-context-panel" aria-label={t('workbench.review')}>
        {context}
      </aside>
      {changes}
    </div>
  );
}
