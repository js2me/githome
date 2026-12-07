import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { cn } from '@/shared/lib/cn';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import { CollapsedThreadAvatar } from '../discussions/collapsed-thread-avatar';
import { diffGridClassName } from '../grid-class';
import { DiffLineContent } from './diff-line-content';

const getLineSurfaceClasses = (type: DiffDisplayLine['type']) => {
  switch (type) {
    case 'add':
      return {
        oldNum: '',
        newNum: 'git-diff-line-num--new-added',
        prefix: 'git-diff-prefix--added',
        code: 'git-diff-code--added',
      };
    case 'delete':
      return {
        oldNum: 'git-diff-line-num--old-removed',
        newNum: '',
        prefix: 'git-diff-prefix--removed',
        code: 'git-diff-code--removed',
      };
    case 'no-newline':
      return {
        oldNum: '',
        newNum: '',
        prefix: '',
        code: 'italic text-[var(--diff-hunk-text)]',
      };
    default:
      return {
        oldNum: '',
        newNum: '',
        prefix: '',
        code: '',
      };
  }
};

export const DiffLineRow = observer(
  ({
    line,
    prefix,
    lineKey,
    rowId,
    canComment,
    hasThreads,
    threads,
    isThreadExpanded,
    onToggleThreadExpand,
    isSelected,
    isSelectionStart,
    isSelectionEnd,
    pairedLine,
    onCommentClick,
    onDiscussClick,
    hasAiThread,
    aiBusy,
    isDiscussionOpen,
    onLineMouseDown,
    onLineMouseEnter,
  }: {
    line: DiffDisplayLine;
    prefix: '+' | '-' | ' ';
    lineKey: string | null;
    rowId?: string;
    canComment: boolean;
    hasThreads: boolean;
    threads: InlineDiffThread[];
    isThreadExpanded?: (thread: InlineDiffThread) => boolean;
    onToggleThreadExpand?: (thread: InlineDiffThread) => void;
    isSelected: boolean;
    isSelectionStart: boolean;
    isSelectionEnd: boolean;
    pairedLine: DiffDisplayLine | null;
    onCommentClick: (shiftKey: boolean) => void;
    onDiscussClick?: () => void;
    hasAiThread?: boolean;
    aiBusy?: boolean;
    isDiscussionOpen?: boolean;
    onLineMouseDown?: () => void;
    onLineMouseEnter?: () => void;
  }) => {
    const surface = getLineSurfaceClasses(line.type);
    const isCommentable = canComment && lineKey;
    const aiAction =
      onDiscussClick &&
      t(
        isDiscussionOpen
          ? 'ai.close'
          : hasAiThread
            ? 'ai.openThread'
            : 'ai.discuss',
      );
    const collapsedThreads = threads.filter(
      (thread) => !(isThreadExpanded?.(thread) ?? !thread.resolved),
    );
    const hasVisibleThreads =
      hasThreads && collapsedThreads.length < threads.length;
    const selectionClassName = isSelected
      ? 'bg-blue-50 dark:bg-blue-950/70'
      : '';

    const lineNumInteractionClassName = isCommentable
      ? 'cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/40'
      : '';
    const handleLineNumMouseDown = isCommentable
      ? (event: MouseEvent) => {
          event.preventDefault();
          onLineMouseDown?.();
        }
      : undefined;
    const handleLineNumClick = isCommentable
      ? (event: MouseEvent) => {
          onCommentClick(event.shiftKey);
        }
      : undefined;

    return (
      <div
        className={cn(
          'group relative items-start overflow-visible',
          diffGridClassName,
          hasThreads && 'git-diff-line--has-thread',
          hasVisibleThreads && 'git-diff-line--has-visible-thread',
          isSelected && 'git-diff-line--selected',
        )}
        data-diff-row-id={rowId}
        data-diff-review-unit={
          line.type === 'add' || line.type === 'delete' ? rowId : undefined
        }
        onMouseEnter={isCommentable ? onLineMouseEnter : undefined}
      >
        {collapsedThreads.length > 0 && (
          <div className="git-diff-line-thread-avatars">
            {collapsedThreads.map((thread) => (
              <CollapsedThreadAvatar
                key={thread.discussionId}
                thread={thread}
                onClick={() => onToggleThreadExpand?.(thread)}
              />
            ))}
          </div>
        )}
        <div
          className={cn(
            'git-diff-line-num git-diff-line-num--old-border',
            surface.oldNum,
            selectionClassName,
            lineNumInteractionClassName,
            isSelectionStart &&
              'shadow-[inset_2px_0_0_0_var(--color-accent-blue-emphasis)]',
            isSelectionEnd &&
              'shadow-[inset_2px_0_0_0_var(--color-accent-blue-emphasis)]',
          )}
          onMouseDown={handleLineNumMouseDown}
          onClick={handleLineNumClick}
        >
          <div className="git-diff-line-num-inner">
            {line.oldLine ?? ''}
            {onDiscussClick && (
              <button
                className={cn(
                  'git-diff-comment-button git-diff-ai-button',
                  (hasAiThread || isDiscussionOpen) &&
                    'git-diff-comment-button--visible',
                )}
                type="button"
                title={aiAction}
                aria-label={aiAction}
                aria-expanded={isDiscussionOpen}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onDiscussClick();
                }}
              >
                <AiAgentIcon className="size-3.5" active={aiBusy} />
              </button>
            )}
            {isCommentable && (
              <button
                className={cn(
                  'git-diff-comment-button',
                  isSelected && 'git-diff-comment-button--visible',
                )}
                type="button"
                title={t('diff.addAComment')}
                onMouseDown={(event) => {
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onCommentClick(event.shiftKey);
                }}
              >
                +
              </button>
            )}
          </div>
        </div>
        <div
          className={cn(
            'git-diff-line-num',
            surface.newNum,
            selectionClassName,
            lineNumInteractionClassName,
            isSelectionStart &&
              'shadow-[inset_2px_0_0_0_var(--color-accent-blue-emphasis)]',
            isSelectionEnd &&
              'shadow-[inset_2px_0_0_0_var(--color-accent-blue-emphasis)]',
          )}
          onMouseDown={handleLineNumMouseDown}
          onClick={handleLineNumClick}
        >
          <div className="git-diff-line-num-inner">{line.newLine ?? ''}</div>
        </div>
        <div
          className={cn('git-diff-prefix', surface.prefix, selectionClassName)}
          aria-hidden="true"
        >
          {prefix === ' ' ? '' : prefix}
        </div>
        <div
          className={cn(
            'git-diff-code',
            surface.code,
            selectionClassName,
            isSelected &&
              'shadow-[inset_0_0_0_1px_var(--color-accent-blue-emphasis)]',
          )}
        >
          <code>
            <DiffLineContent
              line={line}
              pairedLine={pairedLine}
              rowId={rowId}
            />
          </code>
        </div>
      </div>
    );
  },
);
