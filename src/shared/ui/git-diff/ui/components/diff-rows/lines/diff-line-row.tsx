import { cn } from '@/shared/lib/cn';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { t } from '@/shared/lib/i18n';
import { derived, type ElementEvent } from '@/shared/lib/solid/dom';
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
const getAiActionLabel = (isOpen?: boolean, hasThread?: boolean) => {
  if (isOpen) return t('ai.close');
  return t(hasThread ? 'ai.openThread' : 'ai.discuss');
};
export const DiffLineRow = (_props: {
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
  splitSide?: 'old' | 'new';
  onCommentClick: (shiftKey: boolean) => void;
  onDiscussClick?: () => void;
  hasAiThread?: boolean;
  aiBusy?: boolean;
  isDiscussionOpen?: boolean;
  onLineMouseDown?: () => void;
  onLineMouseEnter?: () => void;
}) => {
  const surface = derived(() => getLineSurfaceClasses(_props.line.type));
  const isCommentable = derived(() => _props.canComment && _props.lineKey);
  const aiAction = derived(() =>
    getAiActionLabel(_props.isDiscussionOpen, _props.hasAiThread),
  );
  const edgeClassName = derived(
    () =>
      (_props.isSelectionStart || _props.isSelectionEnd) &&
      'shadow-[inset_2px_0_0_0_var(--color-accent-blue-emphasis)]',
  );
  const collapsedThreads = derived(() =>
    _props.threads.filter(
      (thread) => !(_props.isThreadExpanded?.(thread) ?? !thread.resolved),
    ),
  );
  const hasVisibleThreads = derived(
    () =>
      _props.hasThreads &&
      collapsedThreads.value.length < _props.threads.length,
  );
  const selectionClassName = derived(() =>
    _props.isSelected ? 'bg-blue-50 dark:bg-blue-950/70' : '',
  );
  const lineNumInteractionClassName = derived(() =>
    isCommentable.value
      ? 'cursor-pointer hover:bg-blue-50/60 dark:hover:bg-blue-950/40'
      : '',
  );
  const handleLineNumMouseDown = derived(() =>
    isCommentable.value
      ? (event: ElementEvent<MouseEvent, Element>) => {
          event.preventDefault();
          _props.onLineMouseDown?.();
        }
      : undefined,
  );
  const handleLineNumClick = derived(() =>
    isCommentable.value
      ? (event: ElementEvent<MouseEvent, Element>) => {
          _props.onCommentClick(event.shiftKey);
        }
      : undefined,
  );
  return (
    <div
      class={cn(
        'group relative items-start overflow-visible',
        diffGridClassName,
        _props.splitSide && 'git-diff-grid--split',
        _props.hasThreads && 'git-diff-line--has-thread',
        hasVisibleThreads.value && 'git-diff-line--has-visible-thread',
        _props.isSelected && 'git-diff-line--selected',
      )}
      data-diff-row-id={_props.rowId}
      data-diff-review-unit={
        _props.line.type === 'add' || _props.line.type === 'delete'
          ? _props.rowId
          : undefined
      }
      onMouseEnter={isCommentable.value ? _props.onLineMouseEnter : undefined}
    >
      {collapsedThreads.value.length > 0 && (
        <div class="git-diff-line-thread-avatars">
          {collapsedThreads.value.map((thread) => (
            <CollapsedThreadAvatar
              thread={thread}
              onClick={() => _props.onToggleThreadExpand?.(thread)}
            />
          ))}
        </div>
      )}
      <div
        class={cn(
          'git-diff-line-num',
          !_props.splitSide && 'git-diff-line-num--old-border',
          _props.splitSide === 'new'
            ? surface.value.newNum
            : surface.value.oldNum,
          selectionClassName.value,
          lineNumInteractionClassName.value,
          edgeClassName.value,
        )}
        onMouseDown={handleLineNumMouseDown.value}
        onClick={handleLineNumClick.value}
      >
        {(_props.splitSide === 'new'
          ? _props.line.newLine
          : _props.line.oldLine) ?? ''}
        {_props.onDiscussClick && (
          <button
            class={cn(
              'git-diff-comment-button git-diff-ai-button',
              (_props.hasAiThread || _props.isDiscussionOpen) &&
                'git-diff-comment-button--visible',
            )}
            type="button"
            title={aiAction.value}
            aria-label={aiAction.value}
            aria-expanded={_props.isDiscussionOpen}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              _props.onDiscussClick?.();
            }}
          >
            <AiAgentIcon className="size-3.5" active={_props.aiBusy} />
          </button>
        )}
        {isCommentable.value && (
          <button
            class={cn(
              'git-diff-comment-button',
              _props.isSelected && 'git-diff-comment-button--visible',
            )}
            type="button"
            title={t('diff.addAComment')}
            onMouseDown={(event) => {
              event.stopPropagation();
            }}
            onClick={(event) => {
              event.stopPropagation();
              _props.onCommentClick(event.shiftKey);
            }}
          >
            +
          </button>
        )}
      </div>
      {!_props.splitSide && (
        <div
          class={cn(
            'git-diff-line-num',
            surface.value.newNum,
            selectionClassName.value,
            lineNumInteractionClassName.value,
            edgeClassName.value,
          )}
          onMouseDown={handleLineNumMouseDown.value}
          onClick={handleLineNumClick.value}
        >
          {_props.line.newLine ?? ''}
        </div>
      )}
      <div
        class={cn(
          'git-diff-prefix',
          surface.value.prefix,
          selectionClassName.value,
        )}
        aria-hidden="true"
      >
        {_props.prefix === ' ' ? '' : _props.prefix}
      </div>
      <div
        class={cn(
          'git-diff-code',
          surface.value.code,
          selectionClassName.value,
          _props.isSelected &&
            'shadow-[inset_0_0_0_1px_var(--color-accent-blue-emphasis)]',
        )}
      >
        <DiffLineContent
          line={_props.line}
          pairedLine={_props.pairedLine}
          rowId={_props.rowId}
          syntaxSide={_props.splitSide}
        />
      </div>
    </div>
  );
};
