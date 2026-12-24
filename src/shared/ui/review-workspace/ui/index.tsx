import { useCreateViewModel } from 'mobx-view-model-solid';
import { children } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ReviewWorkspaceFrameVM } from '../model/vm';
import { ReviewBackToTop } from './components/back-to-top';
import './review-workspace.css';
export const ReviewWorkspaceFrame = (
  props: ReviewWorkspaceFrameVM['payload'],
) => {
  const model = useCreateViewModel(ReviewWorkspaceFrameVM, () => ({
    onAttach: props.onAttach,
    mobileFiles: props.mobileFiles,
    sidebar: null,
    header: null,
    panels: null,
    overview: null,
    context: null,
    changes: null,
  }));
  const review = children(() => props.review);
  const contextPanel = (
    <aside class="mr-context-panel" aria-label={t('workbench.review')}>
      {review() ? (
        <>
          <div class="mr-context-review">{review()}</div>
          <div class="mr-context-details">{props.context}</div>
        </>
      ) : (
        props.context
      )}
    </aside>
  );
  const overviewPanel = (
    <div class="mr-overview-body">
      {!review() && props.header}
      {props.panels}
      <div class="mr-overview-content">{props.overview}</div>
    </div>
  );
  return (
    <div
      class="mr-overview-workspace"
      data-review-panel={Boolean(review()) || undefined}
      ref={(element) => bindElement(element, () => model.workspace)}
      onTouchStart={props.mobileFiles.onTouchStart}
      onTouchEnd={props.mobileFiles.onTouchEnd}
      onTouchCancel={props.mobileFiles.onTouchCancel}
    >
      {props.sidebar}
      {review() ? (
        <div class="mr-overview-summary">
          <div class="mr-overview-header">{props.header}</div>
          {overviewPanel}
        </div>
      ) : (
        overviewPanel
      )}
      {contextPanel}
      {props.changes}
      {model.showBackToTop && <ReviewBackToTop onClick={model.backToTop} />}
    </div>
  );
};
