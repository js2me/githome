import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { CollapsedThreadAvatar } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/collapsed-thread-avatar';
import { DiffLineContent } from '@/shared/ui/git-diff/ui/components/diff-rows/lines/diff-line-content';
import { DiffSyntaxHighlightProvider } from '@/shared/ui/git-diff/ui/components/diff-syntax-highlight';
import { DiscussionDiffSnippetVM } from '../../../../model/discussions/diff-snippet';
export const DiscussionDiffSnippet = withPropsViewModel(
  DiscussionDiffSnippetVM,
  ({ model }) => {
    return (
      <div
        class="mr-discussion-diff-scroll"
        role="region"
        aria-label={t('discussion.diffPreview')}
        tabIndex={0}
        dir="ltr"
      >
        <DiffSyntaxHighlightProvider highlighting={model.highlighting}>
          {model.rows.map(({ line }, index) => (
            <>
              {line.gapBefore && (
                <div
                  class="mr-discussion-diff-gap"
                  aria-label={t('diff.hiddenUnchangedLines')}
                >
                  …
                </div>
              )}
              <div
                class="mr-discussion-diff-row"
                data-discussion-diff-line
                data-selected={line.selected}
                data-type={line.type}
              >
                {model.avatarRowIndex !== -1 && (
                  <div class="mr-discussion-diff-gutter">
                    {index === model.avatarRowIndex && (
                      <CollapsedThreadAvatar {...model.payload.avatar} />
                    )}
                  </div>
                )}
                <span class="mr-discussion-diff-number">{line.oldLine}</span>
                <span class="mr-discussion-diff-number">{line.newLine}</span>
                <span class="mr-discussion-diff-prefix">
                  {line.type === 'add'
                    ? '+'
                    : line.type === 'delete'
                      ? '−'
                      : ''}
                </span>
                <code class="mr-discussion-diff-code">
                  <DiffLineContent line={line} pairedLine={null} />
                </code>
              </div>
            </>
          ))}
        </DiffSyntaxHighlightProvider>
      </div>
    );
  },
);
