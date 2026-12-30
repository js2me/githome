import { useViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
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
import { CircleExclamation, Code, Timeline } from '@/shared/lib/solid/icons';
import { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { workspaceTabTitle } from '../../../../model/workspace/workspace-tab-title';
import { CloseIcon } from '../../close-icon';
import { QueueCount } from '../queue-count';
import { WorkspaceMrStatuses } from './workspace-mr-statuses';
import { WorkspaceTabIcon } from './workspace-tab-icon';
export function WorkspaceItemRow(props: {
  item: WorkspaceTab;
  details?: string;
  onClose: () => void;
}) {
  const model = useViewModel(WorkspacePickerVM);
  const queued = () =>
    model.globals.navigation.files.queues.count(props.item.id);

  const isList = () => props.details !== undefined;
  const TreeIcon = isPipelinesNavItem(props.item)
    ? Timeline
    : isFilesNavItem(props.item)
      ? Code
      : isIssueNavItem(props.item)
        ? CircleExclamation
        : null;
  const isActive = createMemo(
    () => activeWorkspaceTabId(model.globals) === props.item.id,
  );

  const title = createMemo(() => workspaceTabTitle(props.item));

  const account = createMemo(() =>
    model.globals.stores.settings.connectionOptions.length > 1
      ? model.globals.stores.settings.connectionOptions.find(
          ({ id }) => id === props.item.payload.connectionId,
        )?.label
      : undefined,
  );
  const label = () =>
    isForgeWorkspaceTab(props.item)
      ? `${props.item.payload.owner}/${props.item.payload.repo} · ${title()}`
      : title();
  return (
    <li
      data-workbench-row
      class={cn(
        'group flex min-w-0 items-center rounded-lg transition',
        isActive()
          ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
          : 'text-fg-default hover:bg-[var(--glass-hover)]',
      )}
    >
      <button
        class="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2"
        data-workbench-option="tab"
        type="button"
        title={account() ? `${label()} · ${account()}` : label()}
        aria-current={isActive() ? 'page' : undefined}
        onClick={() => {
          props.onClose();
          selectWorkspaceTab(model.globals, props.item);
        }}
      >
        {isList() ? (
          <WorkspaceTabIcon
            item={props.item}
            agentBusy={
              isMergeRequestNavItem(props.item) &&
              model.globals.navigation.mergeRequests.isChatBusy(props.item.id)
            }
          />
        ) : (
          TreeIcon && (
            <TreeIcon className="size-3.5 shrink-0" aria-hidden="true" />
          )
        )}
        <span class="workspace-tree-label contents">
          <span class="workspace-tree-title min-w-0 flex-1 truncate">
            {isList() ? title() : label()}
          </span>
          {props.details && (
            <span class="workspace-tab-details">{props.details}</span>
          )}
          {isMergeRequestNavItem(props.item) && (
            <WorkspaceMrStatuses
              compact={isList()}
              status={props.item.payload.status}
              review={model.reviewFor(props.item)}
            />
          )}
        </span>
        <QueueCount count={queued()} />
      </button>
      <button
        class="mr-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-fg-muted transition hover:bg-black/5 hover:text-fg-default focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:bg-white/10"
        type="button"
        aria-label={t('navigation.close', {
          v1: title(),
        })}
        title={t('navigation.closeItem')}
        onClick={() => {
          if (queued()) props.onClose();
          dismissWorkspaceTab(model.globals, props.item);
        }}
      >
        <CloseIcon />
      </button>
    </li>
  );
}
