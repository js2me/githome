import { createMemo } from 'solid-js';
import {
  ChevronDown,
  ChevronRight,
  File,
  Folder,
} from '@/shared/lib/solid/icons';
import type { LocalFileNode } from '../../model/tree';
import type { LocalFilesVM } from '../../model/vm';
export const LocalTreeNode = (props: {
  node: LocalFileNode;
  model: LocalFilesVM;
}) => {
  const model = props.model;
  const expanded = createMemo(() => model.expanded.has(props.node.path));
  const directory = () => Boolean(props.node.children);
  return (
    <li>
      <button
        type="button"
        class="glass-control flex w-full min-w-0 items-center gap-1 rounded-md p-1 text-start text-xs aria-current:font-bold"
        aria-expanded={directory() ? expanded() : undefined}
        aria-current={
          !directory() && model.file === props.node.path ? 'true' : undefined
        }
        title={props.node.path}
        onClick={() =>
          directory()
            ? model.toggle(props.node.path)
            : void model.select(props.node.path)
        }
      >
        {directory() &&
          (expanded() ? (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          ))}
        {directory() ? (
          <Folder className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <File className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span class="truncate">{props.node.name}</span>
      </button>
      {expanded() && props.node.children && (
        <ul class="ms-3 grid gap-0.5">
          {props.node.children.map((child) => (
            <LocalTreeNode node={child} model={model} />
          ))}
        </ul>
      )}
    </li>
  );
};
