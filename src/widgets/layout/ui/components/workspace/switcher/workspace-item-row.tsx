import { CircleExclamation, Code, Timeline } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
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
import type { WorkspacePickerVM } from '../../../../model/workspace/workspace-picker';
import { workspaceTabTitle } from '../../../../model/workspace/workspace-tab-title';
import { CloseIcon } from '../../close-icon';
import { WorkspaceMrStatuses } from './workspace-mr-statuses';

export const WorkspaceItemRow = observer(function WorkspaceItemRow({
  item,
  model,
  onClose,
}: {
  item: WorkspaceTab;
  model: WorkspacePickerVM;
  onClose: () => void;
}) {
  const isPipelines = isPipelinesNavItem(item);
  const isIssue = isIssueNavItem(item);
  const isActive = activeWorkspaceTabId(model.globals) === item.id;
  const title = workspaceTabTitle(item);
  const accounts = model.globals.stores.settings.connectionOptions;
  const account =
    accounts.length > 1
      ? accounts.find(({ id }) => id === item.payload.connectionId)?.label
      : undefined;
  const label = isForgeWorkspaceTab(item)
    ? `${item.payload.owner}/${item.payload.repo} · ${title}`
    : title;
  return (
    <li
      data-workbench-row
      className={cn(
        'group flex min-w-0 items-center rounded-lg transition',
        isActive
          ? 'bg-[var(--glass-selected)] text-[var(--glass-accent)]'
          : 'text-fg-default hover:bg-[var(--glass-hover)]',
      )}
    >
      <button
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-brand focus-visible:-outline-offset-2"
        data-workbench-option="tab"
        type="button"
        title={account ? `${label} · ${account}` : label}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => {
          onClose();
          selectWorkspaceTab(model.globals, item);
        }}
      >
        {isPipelines && <Timeline className="size-3.5 shrink-0" aria-hidden />}
        {isFilesNavItem(item) && (
          <Code className="size-3.5 shrink-0" aria-hidden />
        )}
        {isIssue && (
          <CircleExclamation className="size-3.5 shrink-0" aria-hidden />
        )}
        <span className="workspace-tree-label contents">
          <span className="workspace-tree-title min-w-0 flex-1 truncate">
            {label}
          </span>
          {isMergeRequestNavItem(item) && (
            <WorkspaceMrStatuses
              status={item.payload.status}
              review={model.reviewFor(item.id)}
            />
          )}
        </span>
      </button>
      <button
        className="mr-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-fg-muted transition hover:bg-black/5 hover:text-fg-default focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:bg-white/10"
        type="button"
        aria-label={t('navigation.close', { v1: title })}
        title={t('navigation.closeItem')}
        onClick={() => {
          dismissWorkspaceTab(model.globals, item);
        }}
      >
        <CloseIcon />
      </button>
    </li>
  );
});
