import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
import type { MobileFilesPane } from '../model/mobile-files-pane';
import './review-workspace.css';

export function ReviewWorkspaceFrame({
  mobileFiles,
  sidebar,
  header,
  panels,
  overview,
  review,
  context,
  changes,
  onAttach,
}: {
  mobileFiles: MobileFilesPane;
  sidebar: ReactNode;
  header: ReactNode;
  panels: ReactNode;
  overview: ReactNode;
  review?: ReactNode;
  context: ReactNode;
  changes: ReactNode;
  onAttach: (node: HTMLDivElement | null) => void;
}) {
  const contextPanel = (
    <aside className="mr-context-panel" aria-label={t('workbench.review')}>
      {review ? (
        <>
          <div className="mr-context-review">{review}</div>
          <div className="mr-context-details">{context}</div>
        </>
      ) : (
        context
      )}
    </aside>
  );

  return (
    <div
      className="mr-overview-workspace"
      data-review-panel={Boolean(review) || undefined}
      ref={onAttach}
      onTouchStart={mobileFiles.onTouchStart}
      onTouchEnd={mobileFiles.onTouchEnd}
      onTouchCancel={mobileFiles.onTouchCancel}
    >
      {sidebar}
      {review && <div className="mr-overview-header">{header}</div>}
      {review && contextPanel}
      <div className="mr-overview-body">
        {!review && header}
        {panels}
        <div className="mr-overview-content">{overview}</div>
      </div>
      {!review && contextPanel}
      {changes}
    </div>
  );
}
