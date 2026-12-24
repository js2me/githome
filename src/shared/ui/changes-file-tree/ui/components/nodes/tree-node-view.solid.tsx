/** @jsxImportSource solid-js */
import renamed from '@gravity-ui/icons/svgs/arrow-right-arrow-left.svg?inline';
import deleted from '@gravity-ui/icons/svgs/circle-minus-fill.svg?inline';
import added from '@gravity-ui/icons/svgs/circle-plus-fill.svg?inline';
import comment from '@gravity-ui/icons/svgs/comment.svg?inline';
import modified from '@gravity-ui/icons/svgs/pencil.svg?inline';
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
  // Each row is keyed by its immutable snapshot in FileList.
  const { node, guides } = props;
  const file = node.type === 'file' ? node : null;
  const group = file?.change.localGroup;
  const depth = guides.length;
  const statusLabel = () => file && t(`review.${file.status}`);
  return (
    <button
      class="changes-file-tree__row"
      classList={{
        'changes-file-tree__row--branch': depth > 0,
        'changes-file-tree__row--active': props.isActive,
      }}
      type="button"
      style={{ '--tree-depth': depth }}
      data-changes-file-id={
        file ? getChangesTreeFileDataId(file.id) : undefined
      }
      aria-expanded={file ? undefined : props.expanded}
      aria-current={(file && props.isActive) || undefined}
      title={group ? `${node.path} · ${t(`localCopies.${group}`)}` : node.path}
      onClick={() =>
        file ? props.onSelectFile(file.id) : props.onToggleFolder()
      }
    >
      {guides.map(
        (continues, level) =>
          (continues || level === depth - 1) && (
            <span
              class="changes-file-tree__guide"
              style={{ '--tree-level': level, bottom: continues ? '0' : '50%' }}
              aria-hidden="true"
            />
          ),
      )}
      <span class="changes-file-tree__row-icon">
        <FileIcon path={node.path} folder={!file} expanded={props.expanded} />
      </span>
      <span class="changes-file-tree__row-label">{node.name}</span>
      {group && (
        <span class="shrink-0 text-fg-muted text-xs">
          {t(`localCopies.group.${group}`)}
        </span>
      )}
      {file && (
        <>
          <span class="changes-file-tree__row-stats">
            {file.additions > 0 && (
              <span class="changes-file-tree__stat-added">
                +{file.additions}
              </span>
            )}
            {file.deletions > 0 && (
              <span class="changes-file-tree__stat-removed">
                −{file.deletions}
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
            class={`changes-file-tree__status-icon changes-file-tree__status-icon--${file.status}`}
            role="img"
            aria-label={statusLabel() ?? undefined}
            title={statusLabel() ?? undefined}
          >
            <Icon src={icons[file.status]} size={14} />
          </span>
        </>
      )}
    </button>
  );
}
