import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';
import { cn } from '@/shared/lib/cn';
import { codeFontSizeKey } from '@/shared/lib/code-view-preferences';
import { getDiffFileElementId } from '@/shared/lib/diff/diff-search';
import type { FileGitDiff } from '../../model/file-git-diff';
import { GitDiffFileCard } from './git-diff-file-card';

export const GitDiffFile = observer(({ model }: { model: FileGitDiff }) => {
  const { content, meta, viewport } = model;
  const show = viewport.showBody;
  const collapsed = content.isContentCollapsed || meta.isDiffContentHidden;
  return (
    <article
      ref={viewport.attachArticle}
      id={getDiffFileElementId(model.fileKey)}
      data-diff-reviewed={content.isReviewed ? '' : undefined}
      data-diff-in-reviewed-stack={content.isInReviewedStack ? '' : undefined}
      data-diff-auto-reviewable={meta.isAutoReviewable}
      data-diff-comment-editing={
        show && (model.comments.isEditingComment || model.rows.hasEditors)
      }
      data-diff-placeholder={show ? undefined : ''}
      className={cn(
        'w-full min-w-0 rounded-lg border bg-white dark:bg-gray-900',
        show && meta.isActive
          ? 'border-accent-blue ring-2 ring-[var(--color-accent-blue-ring)] dark:border-accent-blue'
          : 'border-[var(--diff-border)]',
      )}
      style={
        show
          ? undefined
          : ({
              '--diff-code-font-size': `${codeFontSizeKey.value}px`,
              minHeight:
                viewport.measuredHeight > 0
                  ? viewport.measuredHeight
                  : collapsed
                    ? '3.5rem'
                    : `calc(${meta.deferredBodyHeight} + 3.5rem)`,
            } as CSSProperties)
      }
      onClickCapture={(event) => {
        if (
          !(event.target as HTMLElement).closest(
            'button, a, input, textarea, select, label, dialog',
          )
        )
          model.navigation.setActive();
      }}
    >
      {show && <GitDiffFileCard model={model} />}
    </article>
  );
});
