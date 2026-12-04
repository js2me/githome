import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { ReviewWorkspaceFrameVM } from '../model/vm';
import { ReviewBackToTop } from './components/back-to-top';
import './review-workspace.css';

export const ReviewWorkspaceFrame = withPropsViewModel(
  ReviewWorkspaceFrameVM,
  ({
    model,
    mobileFiles,
    sidebar,
    header,
    panels,
    overview,
    review,
    context,
    changes,
  }) => {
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
    const overviewPanel = (
      <div className="mr-overview-body">
        {!review && header}
        {panels}
        <div className="mr-overview-content">{overview}</div>
      </div>
    );

    return (
      <div
        className="mr-overview-workspace"
        data-review-panel={Boolean(review) || undefined}
        ref={model.workspace}
        onTouchStart={mobileFiles.onTouchStart}
        onTouchEnd={mobileFiles.onTouchEnd}
        onTouchCancel={mobileFiles.onTouchCancel}
      >
        {sidebar}
        {review ? (
          <div className="mr-overview-summary">
            <div className="mr-overview-header">{header}</div>
            {overviewPanel}
          </div>
        ) : (
          overviewPanel
        )}
        {contextPanel}
        {changes}
        {model.showBackToTop && <ReviewBackToTop onClick={model.backToTop} />}
      </div>
    );
  },
);
