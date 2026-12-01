import { CodePullRequest, Xmark } from '@gravity-ui/icons';
import type { ReactNode, Ref } from 'react';
import { t } from '@/shared/lib/i18n';

export function WorkbenchItemTab({
  label,
  title,
  account,
  current,
  targetRef,
  closeRef,
  closeKeyShortcuts,
  avatar,
  icon = <CodePullRequest className="size-4 text-brand" aria-hidden />,
  onSelect,
  onClose,
}: {
  label: string;
  title: string;
  account?: string;
  current: boolean;
  targetRef?: Ref<HTMLButtonElement>;
  closeRef?: Ref<HTMLButtonElement>;
  closeKeyShortcuts: string;
  avatar?: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  onClose: (element: HTMLElement) => void;
}) {
  return (
    <div
      className="workbench-tab workbench-item-tab"
      data-current={current}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault();
      }}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        onClose(event.currentTarget);
      }}
    >
      <button
        ref={targetRef}
        type="button"
        title={label}
        aria-current={current ? 'page' : undefined}
        className="workbench-tab-target"
        onClick={onSelect}
      >
        {icon}
        {avatar}
        <span className="truncate">{title}</span>
        {account && (
          <span className="max-w-24 shrink-0 truncate text-fg-muted text-xs">
            {account}
          </span>
        )}
      </button>
      <button
        ref={closeRef}
        type="button"
        className="workbench-tab-close"
        aria-label={t('navigation.close', { v1: label })}
        aria-keyshortcuts={current ? closeKeyShortcuts : undefined}
        title={t('navigation.closeItem')}
        onClick={(event) => onClose(event.currentTarget)}
      >
        <Xmark className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
