import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';
import { t } from '@/shared/lib/i18n';
import { CodeReview } from '@/widgets/code-review';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { getGitlabReviewProps } from '../review-props';
import { getGitlabCommitProps } from './commit-review-props';
import { MrEditorSidebar } from './mr-editor-sidebar';
import { MrEditorToolbar } from './mr-editor-toolbar';

export const MrEditorWorkspace = observer(
  ({ model }: { model: MergeRequestDetailVM }) => {
    const { zen } = model;

    return (
      <div
        className="mr-editor"
        data-zen={zen}
        style={{ '--mr-editor-width': `${model.width}px` } as CSSProperties}
      >
        <CodeReview
          {...(model.commits.selectedId
            ? getGitlabCommitProps(model)
            : getGitlabReviewProps(model))}
          autoReviewPlacement="layout"
          layout={({ tree, content, autoReviewToggle }) => (
            <>
              <MrEditorToolbar
                model={model}
                zen={zen}
                onToggleZen={model.toggleZen}
              />
              <div className="mr-editor-grid">
                {!zen && (
                  <MrEditorSidebar
                    model={model}
                    tree={tree}
                    autoReviewToggle={autoReviewToggle}
                  />
                )}
                <section
                  className="mr-editor-content"
                  aria-label={t('review.changes')}
                >
                  {content}
                </section>
              </div>
            </>
          )}
        />
      </div>
    );
  },
);
