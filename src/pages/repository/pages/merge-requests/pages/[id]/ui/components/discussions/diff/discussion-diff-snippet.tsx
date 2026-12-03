import { withPropsViewModel } from 'mobx-view-model-react';
import { Fragment } from 'react';
import { t } from '@/shared/lib/i18n';
import { CollapsedThreadAvatar } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/collapsed-thread-avatar';
import { DiffLineContent } from '@/shared/ui/git-diff/ui/components/diff-rows/lines/diff-line-content';
import { DiffSyntaxHighlightProvider } from '@/shared/ui/git-diff/ui/components/diff-syntax-highlight';
import { DiscussionDiffSnippetVM } from '../../../../model/discussions/diff-snippet';

export const DiscussionDiffSnippet = withPropsViewModel(
  DiscussionDiffSnippetVM,
  ({ model }) => (
    <div
      className="mr-discussion-diff-scroll"
      role="region"
      aria-label={t('discussion.diffPreview')}
      tabIndex={0}
      dir="ltr"
    >
      <DiffSyntaxHighlightProvider highlighting={model.highlighting}>
        {model.rows.map(({ line, id }, index) => (
          <Fragment key={id}>
            {line.gapBefore && (
              <div
                className="mr-discussion-diff-gap"
                aria-label={t('diff.hiddenUnchangedLines')}
              >
                …
              </div>
            )}
            <div
              className="mr-discussion-diff-row"
              data-discussion-diff-line
              data-selected={line.selected}
              data-type={line.type}
            >
              {model.avatarRowIndex !== -1 && (
                <div className="mr-discussion-diff-gutter">
                  {index === model.avatarRowIndex && (
                    <CollapsedThreadAvatar {...model.payload.avatar} />
                  )}
                </div>
              )}
              <span className="mr-discussion-diff-number">{line.oldLine}</span>
              <span className="mr-discussion-diff-number">{line.newLine}</span>
              <span className="mr-discussion-diff-prefix">
                {line.type === 'add' ? '+' : line.type === 'delete' ? '−' : ''}
              </span>
              <code className="mr-discussion-diff-code">
                <DiffLineContent line={line} pairedLine={null} />
              </code>
            </div>
          </Fragment>
        ))}
      </DiffSyntaxHighlightProvider>
    </div>
  ),
);
