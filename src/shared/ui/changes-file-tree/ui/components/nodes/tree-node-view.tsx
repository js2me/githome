import { Comment } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { CSSProperties } from 'react';
import { cn } from '@/shared/lib/cn';
import { getChangesTreeFileDataId } from '@/shared/lib/diff/diff-search';
import type { ChangesTreeNode } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { FileTypeIcon } from '@/shared/ui/file-type-icon/ui';
import { FileStatusIcon } from './file-status-icon';

export const TreeNodeView = observer(
  ({
    node,
    rowKey,
    depth,
    isActive,
    expanded,
    hasDiscussions,
    onToggleFolder,
    onSelectFile,
  }: {
    node: ChangesTreeNode;
    rowKey: string;
    depth: number;
    isActive: boolean;
    expanded: boolean;
    hasDiscussions: boolean;
    onToggleFolder: (key: string) => void;
    onSelectFile: (fileKey: string) => void;
  }) => {
    const className = cn(
      'changes-file-tree__row',
      depth > 0 && 'changes-file-tree__row--branch',
      isActive && 'changes-file-tree__row--active',
    );
    const style = { '--tree-depth': depth } as CSSProperties;

    if (node.type === 'folder') {
      return (
        <button
          className={className}
          type="button"
          style={style}
          title={node.path}
          aria-expanded={expanded}
          onClick={() => onToggleFolder(rowKey)}
        >
          <span className="changes-file-tree__row-icon">
            <FileTypeIcon path={node.path} folder expanded={expanded} />
          </span>
          <span className="changes-file-tree__row-label">{node.name}</span>
        </button>
      );
    }

    return (
      <button
        className={className}
        type="button"
        data-changes-file-id={getChangesTreeFileDataId(node.id)}
        aria-current={isActive || undefined}
        style={style}
        title={
          node.change.localGroup
            ? `${node.path} · ${t(`localCopies.${node.change.localGroup}`)}`
            : node.path
        }
        onClick={() => onSelectFile(node.id)}
      >
        <span className="changes-file-tree__row-icon">
          <FileTypeIcon path={node.path} />
        </span>
        <span className="changes-file-tree__row-label">{node.name}</span>
        {node.change.localGroup && (
          <span className="shrink-0 text-fg-muted text-xs">
            {t(`localCopies.group.${node.change.localGroup}`)}
          </span>
        )}
        <span className="changes-file-tree__row-stats">
          {node.additions > 0 && (
            <span className="changes-file-tree__stat-added">
              +{node.additions}
            </span>
          )}
          {node.deletions > 0 && (
            <span className="changes-file-tree__stat-removed">
              −{node.deletions}
            </span>
          )}
        </span>
        {hasDiscussions && (
          <span
            className="changes-file-tree__comment-icon"
            title={t('review.hasComments')}
            aria-hidden="true"
          >
            <Comment />
          </span>
        )}
        <FileStatusIcon status={node.status} />
      </button>
    );
  },
);
