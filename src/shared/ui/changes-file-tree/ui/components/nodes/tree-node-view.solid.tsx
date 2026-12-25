import { createMemo, Show } from 'solid-js';
import { getChangesTreeFileDataId } from '@/shared/lib/diff/diff-search';
import type { ChangesTreeNode } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { Comment } from '@/shared/lib/solid/icons';
import { FileTypeIcon } from '@/shared/ui/file-type-icon/ui';
import { FileStatusIcon } from './file-status-icon';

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
  const guides = createMemo(() => props.guides, undefined, {
    equals: (a, b) =>
      a.length === b.length && a.every((value, index) => value === b[index]),
  });
  const fileId = () => {
    const entry = file();
    return entry && getChangesTreeFileDataId(entry.id);
  };
  const title = () => {
    const local = file()?.change.localGroup;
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
        'changes-file-tree__row--branch': guides().length > 0,
        'changes-file-tree__row--active': props.isActive,
      }}
      type="button"
      style={{ '--tree-depth': guides().length }}
      data-changes-file-id={fileId()}
      aria-expanded={file() ? undefined : props.expanded}
      aria-current={(file() && props.isActive) || undefined}
      title={title()}
      onClick={select}
    >
      {guides().map(
        (continues, level) =>
          (continues || level === guides().length - 1) && (
            <span
              class="changes-file-tree__guide"
              style={{ '--tree-level': level, bottom: continues ? '0' : '50%' }}
              aria-hidden="true"
            />
          ),
      )}
      <span class="changes-file-tree__row-icon">
        <FileTypeIcon
          path={props.node.path}
          folder={!file()}
          expanded={props.expanded}
        />
      </span>
      <span class="changes-file-tree__row-label">{props.node.name}</span>
      <Show when={file()?.change.localGroup} keyed>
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
                <Comment width={14} height={14} />
              </span>
            )}
            <FileStatusIcon status={entry().status} />
          </>
        )}
      </Show>
    </button>
  );
}
