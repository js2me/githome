import {
  activeWorkspaceTabId,
  dismissWorkspaceTab,
  isFilesNavItem,
  isForgeWorkspaceTab,
  isIssueNavItem,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  selectWorkspaceTab,
  type WorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { CircleExclamation, Code, Timeline } from '@/shared/lib/solid/icons';
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { workspaceTabTitle } from '../../../../model/workspace/workspace-tab-title';
import { CloseIcon } from '../../close-icon';
import { WorkspaceMrStatuses } from './workspace-mr-statuses';
import { WorkspaceTabIcon } from './workspace-tab-icon';
export const WorkspaceItemRow = function WorkspaceItemRow(_props: {
  item: WorkspaceTab;
  details?: string;
  model: WorkspacePickerVM;
  onClose: () => void;
}) {
  const model = _props.model;
  const isList = derived(() => _props.details !== undefined);
  const TreeIcon = isPipelinesNavItem(_props.item)
    ? Timeline
    : isFilesNavItem(_props.item)
      ? Code
      : isIssueNavItem(_props.item)
        ? CircleExclamation
        : null;
  const isActive = derived(
    () => activeWorkspaceTabId(model.globals) === _props.item.id,
  );

  const title = derived(() => workspaceTabTitle(_props.item));
  const accounts = derived(
    () => model.globals.stores.settings.connectionOptions,
  );
  const account = derived(() =>
    accounts.value.length > 1
      ? accounts.value.find(({ id }) => id === _props.item.payload.connectionId)
          ?.label
      : undefined,
  );
  const label = derived(() =>
    isForgeWorkspaceTab(_props.item)
      ? `${_props.item.payload.owner}/${_props.item.payload.repo} · ${title.value}`
      : title.value,
  );
  return (
    <li
      data-workbench-row
      class={cn(
        'group flex min-w-0 items-center rounded-lg transition',
        isActive.value
          ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
          : 'text-fg-default hover:bg-[var(--glass-hover)]',
      )}
    >
      <button
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2"
        data-workbench-option="tab"
        type="button"
        title={
          account.value ? `${label.value} · ${account.value}` : label.value
        }
        aria-current={isActive.value ? 'page' : undefined}
        onClick={() => {
          _props.onClose();
          selectWorkspaceTab(model.globals, _props.item);
        }}
      >
        {isList.value ? (
          <WorkspaceTabIcon
            item={_props.item}
            agentBusy={
              isMergeRequestNavItem(_props.item) &&
              model.globals.navigation.mergeRequests.isChatBusy(_props.item.id)
            }
          />
        ) : (
          TreeIcon && (
            <TreeIcon className="size-3.5 shrink-0" aria-hidden="true" />
          )
        )}
        <span class="workspace-tree-label contents">
          <span class="workspace-tree-title min-w-0 flex-1 truncate">
            {isList.value ? title.value : label.value}
          </span>
          {_props.details && (
            <span class="workspace-tab-details">{_props.details}</span>
          )}
          {isMergeRequestNavItem(_props.item) && (
            <WorkspaceMrStatuses
              compact={isList.value}
              status={_props.item.payload.status}
              review={model.reviewFor(_props.item)}
            />
          )}
        </span>
      </button>
      <button
        class="mr-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-fg-muted transition hover:bg-black/5 hover:text-fg-default focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:bg-white/10"
        type="button"
        aria-label={t('navigation.close', {
          v1: title.value,
        })}
        title={t('navigation.closeItem')}
        onClick={() => {
          dismissWorkspaceTab(model.globals, _props.item);
        }}
      >
        <CloseIcon />
      </button>
    </li>
  );
};
