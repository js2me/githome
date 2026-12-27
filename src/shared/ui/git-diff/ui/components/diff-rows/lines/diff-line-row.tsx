import { computed } from '@xmob/core';
import { createMemo, createSignal } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import type { VirtualDiffRow } from '@/shared/lib/diff/build-diff-virtual-rows';
import { t } from '@/shared/lib/i18n';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import type { FileGitDiff } from '../../../../model/file-git-diff';
import { CollapsedThreadAvatar } from '../discussions/collapsed-thread-avatar';
import { diffGridClassName } from '../grid-class';
import { DiffLineContent } from './diff-line-content';

const lineClasses = {
  add: {
    oldNum: '',
    newNum: 'git-diff-line-num--new-added',
    prefix: 'git-diff-prefix--added',
    code: 'git-diff-code--added',
  },
  delete: {
    oldNum: 'git-diff-line-num--old-removed',
    newNum: '',
    prefix: 'git-diff-prefix--removed',
    code: 'git-diff-code--removed',
  },
  'no-newline': {
    oldNum: '',
    newNum: '',
    prefix: '',
    code: 'italic text-[var(--diff-hunk-text)]',
  },
  context: { oldNum: '', newNum: '', prefix: '', code: '' },
};

// Translation is shared across the mounted lines and follows language changes.
const labels = computed(() => ({
  comment: t('diff.addAComment'),
  open: t('ai.openThread'),
  close: t('ai.close'),
  discuss: t('ai.discuss'),
}));

export function DiffLineRow(props: {
  row: Extract<VirtualDiffRow, { type: 'line' }>;
  file: FileGitDiff;
  splitSide?: 'old' | 'new';
}) {
  const { file, splitSide } = props;
  const { threads } = props.row;
  // The same line kind shares one class set across all positions. Only
  // switching kinds needs to update the four cells.
  const surface = createMemo(() => lineClasses[props.row.line.type]);
  const { selection, rows } = file;
  const hasKey = !!props.row.lineKey;
  const canComment = () => hasKey && file.parent.payload.canComment;
  const edge = () => {
    const { lineSelection } = selection;
    return (
      lineSelection &&
      (lineSelection.startKey === props.row.lineKey ||
        lineSelection.endKey === props.row.lineKey)
    );
  };
  const collapsed = threads.length
    ? createMemo(() =>
        threads.filter((thread) => !rows.isThreadExpanded(thread)),
      )
    : undefined;
  const numberMouseDown = (event: MouseEvent) => {
    const { lineKey } = props.row;
    if (!lineKey || !canComment()) return;
    event.preventDefault();
    selection.handleLineMouseDown(lineKey);
  };
  const comment = (event: MouseEvent) => {
    const { lineKey } = props.row;
    if (lineKey && canComment())
      selection.handleLineClick(lineKey, event.shiftKey);
  };
  // Keep the keyboard target mounted. The two SVG paths are only needed
  // once the action is exposed, or when a discussion is already present.
  const [revealed, setRevealed] = createSignal<string>();
  const revealIcon = () => setRevealed(props.row.id);
  const showIcon = () =>
    revealed() !== undefined && revealed() === props.row.id;
  const ai = () => (hasKey ? file.ai : undefined);
  const existing = () => {
    const threads = ai()?.lineThreads;
    return threads && props.row.lineKey
      ? threads.get(props.row.lineKey)
      : undefined;
  };
  const open = () => {
    const anchor = ai()?.lineAnchor;
    return !!anchor && anchor.endKey === props.row.lineKey;
  };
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
      side === 'new' ? surface().newNum : surface().oldNum,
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
        !!props.row.lineKey &&
          selection.selectedKeys.has(props.row.lineKey) &&
          'git-diff-line--selected',
        edge() && 'git-diff-line--edge',
        canComment() && 'git-diff-line--commentable',
      )}
      data-diff-row-id={props.row.id}
      data-diff-review-unit={
        props.row.prefix === ' ' ? undefined : props.row.id
      }
      onMouseEnter={() => {
        revealIcon();
        const { lineKey } = props.row;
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
        class={numberClass(splitSide ?? 'old')}
        onMouseDown={numberMouseDown}
        onClick={comment}
      >
        {(splitSide === 'new'
          ? props.row.line.newLine
          : props.row.line.oldLine) ?? ''}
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
              if (props.row.lineKey) ai()?.toggleLine(props.row.lineKey);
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
          class={numberClass('new')}
          onMouseDown={numberMouseDown}
          onClick={comment}
        >
          {props.row.line.newLine ?? ''}
        </div>
      )}
      <div class={cn('git-diff-prefix', surface().prefix)} aria-hidden="true">
        {props.row.prefix.trim()}
      </div>
      <div class={cn('git-diff-code', surface().code)}>
        <DiffLineContent
          line={props.row.line}
          pairedLine={props.row.pairedLine}
          rowId={props.row.id}
          syntaxSide={splitSide}
        />
      </div>
    </div>
  );
}
