import { ChevronDown, ChevronRight, File, Folder } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { LocalFileNode } from '../../model/tree';
import type { LocalFilesVM } from '../../model/vm';

export const LocalTreeNode = observer(
  ({ node, model }: { node: LocalFileNode; model: LocalFilesVM }) => {
    const expanded = model.expanded.has(node.path);
    const directory = Boolean(node.children);
    return (
      <li>
        <button
          type="button"
          className="glass-control flex w-full min-w-0 items-center gap-1 rounded-md p-1 text-start text-xs aria-current:font-bold"
          aria-expanded={directory ? expanded : undefined}
          aria-current={
            !directory && model.file === node.path ? 'true' : undefined
          }
          title={node.path}
          onClick={() =>
            directory ? model.toggle(node.path) : void model.select(node.path)
          }
        >
          {directory &&
            (expanded ? (
              <ChevronDown className="size-3 shrink-0" aria-hidden />
            ) : (
              <ChevronRight className="size-3 shrink-0" aria-hidden />
            ))}
          {directory ? (
            <Folder className="size-4 shrink-0" aria-hidden />
          ) : (
            <File className="size-4 shrink-0" aria-hidden />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {expanded && node.children && (
          <ul className="ms-3 grid gap-0.5">
            {node.children.map((child) => (
              <LocalTreeNode
                key={`${Boolean(child.children)}:${child.path}`}
                node={child}
                model={model}
              />
            ))}
          </ul>
        )}
      </li>
    );
  },
);
