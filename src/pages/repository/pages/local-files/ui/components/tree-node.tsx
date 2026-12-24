import { derived } from '@/shared/lib/solid/dom';
import {
  ChevronDown,
  ChevronRight,
  File,
  Folder,
} from '@/shared/lib/solid/icons';
import type { LocalFileNode } from '../../model/tree';
import type { LocalFilesVM } from '../../model/vm';
export const LocalTreeNode = (_props: {
  node: LocalFileNode;
  model: LocalFilesVM;
}) => {
  const model = _props.model;
  const expanded = derived(() => model.expanded.has(_props.node.path));
  const directory = derived(() => Boolean(_props.node.children));
  return (
    <li>
      <button
        type="button"
        class="glass-control flex w-full min-w-0 items-center gap-1 rounded-md p-1 text-start text-xs aria-current:font-bold"
        aria-expanded={directory.value ? expanded.value : undefined}
        aria-current={
          !directory.value && model.file === _props.node.path
            ? 'true'
            : undefined
        }
        title={_props.node.path}
        onClick={() =>
          directory.value
            ? model.toggle(_props.node.path)
            : void model.select(_props.node.path)
        }
      >
        {directory.value &&
          (expanded.value ? (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          ))}
        {directory.value ? (
          <Folder className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <File className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span class="truncate">{_props.node.name}</span>
      </button>
      {expanded.value && _props.node.children && (
        <ul class="ms-3 grid gap-0.5">
          {_props.node.children.map((child) => (
            <LocalTreeNode node={child} model={model} />
          ))}
        </ul>
      )}
    </li>
  );
};
