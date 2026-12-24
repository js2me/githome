import { createUniqueId } from 'solid-js';
import type { WorkspaceBranch } from '@/features/workspace-navigation';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronDown, Folder, FolderCode } from '@/shared/lib/solid/icons';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { WorkspaceItemRow } from './workspace-item-row';
export const WorkspaceTreeBranch = function WorkspaceTreeBranch(_props: {
  branch: WorkspaceBranch;
  model: WorkspacePickerVM;
  onClose: () => void;
}) {
  const model = _props.model;
  const childrenId = createUniqueId();
  const expanded = derived(
    () =>
      Boolean(model.picker.filter) || !model.collapsed.has(_props.branch.id),
  );

  const path = derived(() =>
    _props.branch.kind === 'namespace'
      ? _props.branch.path
      : _props.branch.kind === 'project'
        ? _props.branch.group.title
        : _props.branch.label,
  );
  const connectionId = derived(() =>
    _props.branch.kind === 'namespace'
      ? _props.branch.connectionId
      : _props.branch.kind === 'project'
        ? _props.branch.group.payload?.connectionId
        : _props.branch.items[0]?.payload.connectionId,
  );
  const accounts = derived(
    () => model.globals.stores.settings.connectionOptions,
  );
  const account = derived(() =>
    accounts.value.length > 1
      ? accounts.value.find(({ id }) => id === connectionId.value)?.label
      : undefined,
  );
  const name = derived(() =>
    account.value ? `${path.value} · ${account.value}` : path.value,
  );
  const label = derived(() =>
    _props.branch.label && _props.branch.label !== 'Загрузка репозитория…'
      ? _props.branch.label
      : t('common.loadingRepository'),
  );
  const Icon = _props.branch.kind === 'namespace' ? Folder : FolderCode;
  return (
    <li class="min-w-0">
      <div
        data-workbench-row
        class="flex min-w-0 items-center rounded-lg text-fg-muted hover:bg-[var(--glass-hover)]"
      >
        <button
          aria-controls={childrenId}
          aria-expanded={expanded.value}
          disabled={Boolean(model.picker.filter)}
          aria-label={t(
            expanded.value
              ? 'navigation.collapseBranch'
              : 'navigation.expandBranch',
            {
              v1: label.value,
            },
          )}
          class="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
          type="button"
          onClick={() => model.toggleBranch(_props.branch.id)}
        >
          <ChevronDown
            className={cn('size-3', !expanded.value && '-rotate-90')}
            aria-hidden="true"
          />
        </button>
        <button
          aria-label={t('navigation.open2', {
            v1: name.value || label.value,
          })}
          class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md py-1.5 pr-2 text-left font-semibold text-xs hover:text-brand focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2"
          data-workbench-option="branch"
          title={name.value || label.value}
          type="button"
          onClick={() => {
            _props.onClose();
            const navigation = model.globals.navigation.mergeRequests;
            if (_props.branch.kind === 'namespace')
              navigation.selectNamespace(
                _props.branch.connectionId,
                _props.branch.path,
              );
            else if (_props.branch.kind === 'project')
              navigation.selectGroup(_props.branch.group);
            else if (_props.branch.items[0])
              model.globals.navigation.forge.selectRepository(
                _props.branch.items[0].payload,
              );
          }}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          <span class="workspace-tree-label contents">
            <span class="workspace-tree-title truncate">{label.value}</span>
            {account.value && !(_props.branch.kind === 'namespace') && (
              <span class="workspace-tree-account max-w-24 truncate text-fg-muted">
                {account.value}
              </span>
            )}
          </span>
        </button>
      </div>
      <ul
        id={childrenId}
        hidden={!expanded.value}
        class="workspace-tree-children m-0 ml-2.5 list-none space-y-0.5 border-[var(--glass-border)] border-l pl-1.5"
      >
        {expanded.value &&
          (_props.branch.kind === 'namespace'
            ? _props.branch.children.map((child) => (
                <WorkspaceTreeBranch
                  branch={child}
                  model={model}
                  onClose={_props.onClose}
                />
              ))
            : _props.branch.items.map((item) => (
                <WorkspaceItemRow
                  item={item}
                  model={model}
                  onClose={_props.onClose}
                />
              )))}
      </ul>
    </li>
  );
};
