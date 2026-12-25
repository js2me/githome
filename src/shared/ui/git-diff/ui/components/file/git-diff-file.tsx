import { type JSX, onCleanup, onMount } from 'solid-js';
import { codeFontSizeKey } from '@/shared/lib/code-view-preferences';
import { getDiffFileElementId } from '@/shared/lib/diff/diff-search';
import { styleSize } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { GitDiffFileCard } from './git-diff-file-card';
export const GitDiffFile = ({ model }: { model: FileGitDiff }) => {
  let article!: HTMLElement;
  onMount(() => {
    model.viewport.attachArticle(article);
    onCleanup(() => model.viewport.attachArticle(null));
  });
  return (
    <article
      ref={article}
      data-nav-path={model.meta.change.new_path}
      data-nav-old-path={model.meta.change.old_path}
      id={getDiffFileElementId(model.fileKey)}
      data-diff-reviewed={model.content.isReviewed ? '' : undefined}
      data-diff-in-reviewed-stack={
        model.content.isInReviewedStack ? '' : undefined
      }
      data-diff-auto-reviewable={model.meta.isAutoReviewable}
      data-diff-comment-editing={
        model.viewport.showBody &&
        (model.comments.isEditingComment || model.rows.hasEditors)
      }
      data-diff-placeholder={model.viewport.showBody ? undefined : ''}
      data-diff-active={
        model.viewport.showBody && model.meta.isActive ? '' : undefined
      }
      class="git-diff-file w-full min-w-0 rounded-lg border bg-white dark:bg-gray-900"
      style={
        model.viewport.showBody
          ? undefined
          : ({
              '--diff-code-font-size': `${codeFontSizeKey.value}px`,
              'min-height': styleSize(
                model.viewport.measuredHeight > 0
                  ? model.viewport.measuredHeight
                  : model.content.isContentCollapsed ||
                      model.meta.isDiffContentHidden
                    ? '3.5rem'
                    : `calc(${model.meta.deferredBodyHeight} + 3.5rem)`,
              ),
            } as JSX.CSSProperties)
      }
      oncapture:click={(event) => {
        if (
          !(event.target as HTMLElement).closest(
            'button, a, input, textarea, select, label, dialog',
          )
        )
          model.navigation.setActive();
      }}
    >
      {model.viewport.showBody && <GitDiffFileCard model={model} />}
    </article>
  );
};
