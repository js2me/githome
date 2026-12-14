import { ChevronDown, Folder, FolderCode } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { useId } from 'react';
import type { WorkspaceBranch } from '@/features/workspace-navigation';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';

export const WorkspaceTreeBranch = observer(function WorkspaceTreeBranch({
  branch,
  model,
  onClose,
}: {
  branch: WorkspaceBranch;
  model: WorkspacePickerVM;
  onClose: () => void;
}) {
  const childrenId = useId();
  const expanded =
    Boolean(model.picker.filter) || !model.collapsed.has(branch.id);
  const isNamespace = branch.kind === 'namespace';
  const path = isNamespace
    ? branch.path
    : branch.kind === 'project'
      ? branch.group.title
      : branch.label;
  const connectionId = isNamespace
    ? branch.connectionId
    : branch.kind === 'project'
      ? branch.group.payload?.connectionId
      : branch.items[0]?.payload.connectionId;
  const accounts = model.globals.stores.settings.connectionOptions;
  const account =
    accounts.length > 1
      ? accounts.find(({ id }) => id === connectionId)?.label
      : undefined;
  const name = account ? `${path} · ${account}` : path;
  const label =
    branch.label && branch.label !== 'Загрузка репозитория…'
      ? branch.label
      : t('common.loadingRepository');
  const Icon = isNamespace ? Folder : FolderCode;
  return (
    <li className="min-w-0">
      <div
        data-workbench-row
        className="flex min-w-0 items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)]"
      >
        <button
          aria-controls={childrenId}
          aria-expanded={expanded}
          disabled={Boolean(model.picker.filter)}
          aria-label={t(
            expanded ? 'navigation.collapseBranch' : 'navigation.expandBranch',
            { v1: label },
          )}
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
          type="button"
          onClick={() => model.toggleBranch(branch.id)}
        >
          <ChevronDown
            className={cn('size-3', !expanded && '-rotate-90')}
            aria-hidden
          />
        </button>
        <button
          aria-label={t('navigation.open2', { v1: name || label })}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2 text-left font-semibold text-xs hover:text-brand focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2"
          data-workbench-option="branch"
          title={name || label}
          type="button"
          onClick={() => {
            onClose();
            const navigation = model.globals.navigation.mergeRequests;
            if (isNamespace)
              navigation.selectNamespace(branch.connectionId, branch.path);
            else if (branch.kind === 'project')
              navigation.selectGroup(branch.group);
            else if (branch.items[0])
              model.globals.navigation.forge.selectRepository(
                branch.items[0].payload,
              );
          }}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className="workspace-tree-label contents">
            <span className="workspace-tree-title truncate">{label}</span>
            {account && !isNamespace && (
              <span className="workspace-tree-account max-w-24 truncate text-fg-muted">
                {account}
              </span>
            )}
          </span>
        </button>
      </div>
      <ul
        id={childrenId}
        hidden={!expanded}
        className="workspace-tree-children m-0 ml-2.5 list-none space-y-0.5 border-[var(--glass-border)] border-l pl-1.5"
      >
        {expanded &&
          (isNamespace
            ? branch.children.map((child) => (
                <WorkspaceTreeBranch
                  key={child.id}
                  branch={child}
                  model={model}
                  onClose={onClose}
                />
              ))
            : branch.items.map((item) => (
                <WorkspaceItemRow
                  key={item.id}
                  item={item}
                  model={model}
                  onClose={onClose}
                />
              )))}
      </ul>
    </li>
  );
});
