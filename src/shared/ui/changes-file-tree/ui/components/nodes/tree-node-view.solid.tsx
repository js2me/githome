import renamed from '@gravity-ui/icons/svgs/arrow-right-arrow-left.svg?inline';
import deleted from '@gravity-ui/icons/svgs/circle-minus-fill.svg?inline';
import added from '@gravity-ui/icons/svgs/circle-plus-fill.svg?inline';
import comment from '@gravity-ui/icons/svgs/comment.svg?inline';
import modified from '@gravity-ui/icons/svgs/pencil.svg?inline';
import { createMemo, Show } from 'solid-js';
import { getChangesTreeFileDataId } from '@/shared/lib/diff/diff-search';
import type { ChangesTreeNode } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { Icon } from '../icon.solid';
import { FileIcon } from './file-icon.solid';
import './file-status-icon.css';

const icons = { added, deleted, modified, renamed };

export function TreeNodeView(props: {
  node: ChangesTreeNode;
  guides: readonly boolean[];
  isActive: boolean;
  expanded: boolean;
  hasDiscussions: boolean;
  onToggleFolder: () => void;
  onSelectFile: (fileKey: string) => void;
}) {
  const file = createMemo(() =>
    props.node.type === 'file' ? props.node : undefined,
  );
  const group = () => file()?.change.localGroup;
  const guides = createMemo(() => props.guides, undefined, {
    equals: (a, b) =>
      a.length === b.length && a.every((value, index) => value === b[index]),
  });
  const depth = () => guides().length;
  const fileId = () => {
    const entry = file();
    return entry && getChangesTreeFileDataId(entry.id);
  };
  const title = () => {
    const local = group();
    return local
      ? `${props.node.path} · ${t(`localCopies.${local}`)}`
      : props.node.path;
  };
  const select = () => {
    const entry = file();
    if (entry) props.onSelectFile(entry.id);
    else props.onToggleFolder();
  };
  return (
    <button
      class="changes-file-tree__row"
      classList={{
        'changes-file-tree__row--branch': depth() > 0,
        'changes-file-tree__row--active': props.isActive,
      }}
      type="button"
      style={{ '--tree-depth': depth() }}
      data-changes-file-id={fileId()}
      aria-expanded={file() ? undefined : props.expanded}
      aria-current={(file() && props.isActive) || undefined}
      title={title()}
      onClick={select}
    >
      {guides().map(
        (continues, level) =>
          (continues || level === depth() - 1) && (
            <span
              class="changes-file-tree__guide"
              style={{ '--tree-level': level, bottom: continues ? '0' : '50%' }}
              aria-hidden="true"
            />
          ),
      )}
      <span class="changes-file-tree__row-icon">
        <FileIcon
          path={props.node.path}
          folder={!file()}
          expanded={props.expanded}
        />
      </span>
      <span class="changes-file-tree__row-label">{props.node.name}</span>
      <Show when={group()} keyed>
        {(local) => (
          <span class="shrink-0 text-fg-muted text-xs">
            {t(`localCopies.group.${local}`)}
          </span>
        )}
      </Show>
      <Show when={file()}>
        {(entry) => (
          <>
            <span class="changes-file-tree__row-stats">
              {entry().additions > 0 && (
                <span class="changes-file-tree__stat-added">
                  +{entry().additions}
                </span>
              )}
              {entry().deletions > 0 && (
                <span class="changes-file-tree__stat-removed">
                  −{entry().deletions}
                </span>
              )}
            </span>
            {props.hasDiscussions && (
              <span
                class="changes-file-tree__comment-icon"
                title={t('review.hasComments')}
                aria-hidden="true"
              >
                <Icon src={comment} size={14} />
              </span>
            )}
            <span
              class={`changes-file-tree__status-icon changes-file-tree__status-icon--${entry().status}`}
              role="img"
              aria-label={t(`review.${entry().status}`)}
              title={t(`review.${entry().status}`)}
            >
              <Icon src={icons[entry().status]} size={14} />
            </span>
          </>
        )}
      </Show>
    </button>
  );
}
