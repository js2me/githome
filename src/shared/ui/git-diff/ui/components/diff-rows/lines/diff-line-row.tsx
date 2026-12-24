import { computed } from 'mobx';
import { createMemo, createSignal } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import type { DiffDisplayLine } from '@/shared/lib/diff/parse-unified-diff';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { FileGitDiff } from '../../../../model/file-git-diff';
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

// Translation is shared across the mounted lines and follows language changes.
const labels = computed(() => ({
  comment: t('diff.addAComment'),
  open: t('ai.openThread'),
  close: t('ai.close'),
  discuss: t('ai.discuss'),
}));

// VirtualDiffRowView mounts a new line for each immutable row.
export function DiffLineRow({
  row,
  file,
  splitSide,
}: {
  row: Extract<VirtualDiffRow, { type: 'line' }>;
  file: FileGitDiff;
  splitSide?: 'old' | 'new';
}) {
  const { line, lineKey, id, threads } = row;
  const surface = getLineSurfaceClasses(line.type);
  const unit = line.type === 'add' || line.type === 'delete' ? id : undefined;
  const firstNumber = (splitSide === 'new' ? line.newLine : line.oldLine) ?? '';
  const secondNumber = line.newLine ?? '';
  const prefix = row.prefix === ' ' ? '' : row.prefix;
  const { selection, rows } = file;
  const canComment = () => !!lineKey && file.parent.payload.canComment;
  const selected = () => !!lineKey && selection.selectedKeys.has(lineKey);
  const edge = () =>
    !!lineKey &&
    (selection.lineSelection?.startKey === lineKey ||
      selection.lineSelection?.endKey === lineKey);
  const collapsed = threads.length
    ? createMemo(() =>
        threads.filter((thread) => !rows.isThreadExpanded(thread)),
      )
    : undefined;
  const numberMouseDown = (event: MouseEvent) => {
    if (!lineKey || !canComment()) return;
    event.preventDefault();
    selection.handleLineMouseDown(lineKey);
  };
  const comment = (event: MouseEvent) => {
    if (lineKey && canComment())
      selection.handleLineClick(lineKey, event.shiftKey);
  };
  // Keep the keyboard target mounted. The two SVG paths are only needed
  // once the action is exposed, or when a discussion is already present.
  const [showIcon, setShowIcon] = createSignal(false);
  const revealIcon = () => setShowIcon(true);
  const ai = () => (lineKey ? file.ai : undefined);
  const existing = () => (lineKey ? ai()?.getLineThread(lineKey) : undefined);
  const open = () => !!lineKey && ai()?.lineAnchor?.endKey === lineKey;
  const aiLabel = () =>
    open()
      ? labels.get().close
      : existing()
        ? labels.get().open
        : labels.get().discuss;
  const numberClass = (side: 'old' | 'new') =>
    cn(
      'git-diff-line-num',
      !splitSide && side === 'old' && 'git-diff-line-num--old-border',
      side === 'new' ? surface.newNum : surface.oldNum,
    );
  return (
    <div
      class={cn(
        'group relative items-start overflow-visible',
        diffGridClassName,
        splitSide && 'git-diff-grid--split',
        collapsed && 'git-diff-line--has-thread',
        collapsed &&
          collapsed().length < threads.length &&
          'git-diff-line--has-visible-thread',
        selected() && 'git-diff-line--selected',
        edge() && 'git-diff-line--edge',
        canComment() && 'git-diff-line--commentable',
      )}
      data-diff-row-id={id}
      data-diff-review-unit={unit}
      onMouseEnter={() => {
        revealIcon();
        if (lineKey && canComment()) selection.handleLineMouseEnter(lineKey);
      }}
    >
      {collapsed && collapsed().length > 0 && (
        <div class="git-diff-line-thread-avatars">
          {collapsed().map((thread) => (
            <CollapsedThreadAvatar
              thread={thread}
              onClick={() => rows.toggleThread(thread)}
            />
          ))}
        </div>
      )}
      <div
        class={/* @once */ numberClass(splitSide ?? 'old')}
        onMouseDown={numberMouseDown}
        onClick={comment}
      >
        {firstNumber}
        {ai() && (
          <button
            class={cn(
              'git-diff-comment-button git-diff-ai-button',
              (existing() || open()) && 'git-diff-comment-button--visible',
            )}
            type="button"
            title={aiLabel()}
            aria-label={aiLabel()}
            aria-expanded={open()}
            onFocus={revealIcon}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              if (lineKey) ai()?.toggleLine(lineKey);
            }}
          >
            {(showIcon() || existing() || open()) && (
              <AiAgentIcon
                className="size-3.5"
                active={!!(open() ? ai()?.lineThread : existing())?.pending}
              />
            )}
          </button>
        )}
        {canComment() && (
          <button
            class="git-diff-comment-button"
            type="button"
            title={labels.get().comment}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              comment(event);
            }}
          >
            +
          </button>
        )}
      </div>
      {!splitSide && (
        <div
          class={/* @once */ numberClass('new')}
          onMouseDown={numberMouseDown}
          onClick={comment}
        >
          {secondNumber}
        </div>
      )}
      <div
        class={/* @once */ cn('git-diff-prefix', surface.prefix)}
        aria-hidden="true"
      >
        {prefix}
      </div>
      <div class={/* @once */ cn('git-diff-code', surface.code)}>
        <DiffLineContent
          line={line}
          pairedLine={row.pairedLine}
          rowId={id}
          syntaxSide={splitSide}
        />
      </div>
    </div>
  );
}
