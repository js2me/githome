import { createMemo, createUniqueId } from 'solid-js';
import type { WorkspaceBranch } from '@/features/workspace-navigation';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, Folder, FolderCode } from '@/shared/lib/solid/icons';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';
export const WorkspaceTreeBranch = function WorkspaceTreeBranch(props: {
  branch: WorkspaceBranch;
  model: WorkspacePickerVM;
  onClose: () => void;
}) {
  const model = props.model;
  const childrenId = createUniqueId();
  const expanded = createMemo(
    () => Boolean(model.picker.filter) || !model.collapsed.has(props.branch.id),
  );

  const path = () =>
    props.branch.kind === 'namespace'
      ? props.branch.path
      : props.branch.kind === 'project'
        ? props.branch.group.title
        : props.branch.label;
  const connectionId = () =>
    props.branch.kind === 'namespace'
      ? props.branch.connectionId
      : props.branch.kind === 'project'
        ? props.branch.group.payload?.connectionId
        : props.branch.items[0]?.payload.connectionId;

  const account = createMemo(() =>
    model.globals.stores.settings.connectionOptions.length > 1
      ? model.globals.stores.settings.connectionOptions.find(
          ({ id }) => id === connectionId(),
        )?.label
      : undefined,
  );
  const name = () => (account() ? `${path()} · ${account()}` : path());
  const label = createMemo(() =>
    props.branch.label && props.branch.label !== 'Загрузка репозитория…'
      ? props.branch.label
      : t('common.loadingRepository'),
  );
  const Icon = props.branch.kind === 'namespace' ? Folder : FolderCode;
  return (
    <li class="min-w-0">
      <div
        data-workbench-row
        class="flex min-w-0 items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)]"
      >
        <button
          aria-controls={childrenId}
          aria-expanded={expanded()}
          disabled={Boolean(model.picker.filter)}
          aria-label={t(
            expanded()
              ? 'navigation.collapseBranch'
              : 'navigation.expandBranch',
            {
              v1: label(),
            },
          )}
          class="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
          type="button"
          onClick={() => model.toggleBranch(props.branch.id)}
        >
          <ChevronDown
            className={cn('size-3', !expanded() && '-rotate-90')}
            aria-hidden="true"
          />
        </button>
        <button
          aria-label={t('navigation.open2', {
            v1: name() || label(),
          })}
          class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2 text-left font-semibold text-xs hover:text-brand focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2"
          data-workbench-option="branch"
          title={name() || label()}
          type="button"
          onClick={() => {
            props.onClose();
            const navigation = model.globals.navigation.mergeRequests;
            if (props.branch.kind === 'namespace')
              navigation.selectNamespace(
                props.branch.connectionId,
                props.branch.path,
              );
            else if (props.branch.kind === 'project')
              navigation.selectGroup(props.branch.group);
            else if (props.branch.items[0])
              model.globals.navigation.forge.selectRepository(
                props.branch.items[0].payload,
              );
          }}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          <span class="workspace-tree-label contents">
            <span class="workspace-tree-title truncate">{label()}</span>
            {account() && !(props.branch.kind === 'namespace') && (
              <span class="workspace-tree-account max-w-24 truncate text-fg-muted">
                {account()}
              </span>
            )}
          </span>
        </button>
      </div>
      <ul
        id={childrenId}
        hidden={!expanded()}
        class="workspace-tree-children m-0 ml-2.5 list-none space-y-0.5 border-[var(--glass-border)] border-l pl-1.5"
      >
        {expanded() &&
          (props.branch.kind === 'namespace'
            ? props.branch.children.map((child) => (
                <WorkspaceTreeBranch
                  branch={child}
                  model={model}
                  onClose={props.onClose}
                />
              ))
            : props.branch.items.map((item) => (
                <WorkspaceItemRow
                  item={item}
                  model={model}
                  onClose={props.onClose}
                />
              )))}
      </ul>
    </li>
  );
};
