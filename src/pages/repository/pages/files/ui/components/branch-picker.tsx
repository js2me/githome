import { useViewModel } from 'mobx-view-model-solid';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { Popup } from '@/shared/ui/popup/ui';
import { FilesPageVM } from '../../model/vm';
export const BranchPicker = () => {
  const model = useViewModel(FilesPageVM);

  return (
    <Popup
      isOpen={model.isBranchPickerOpen}
      onClose={model.closeBranchPicker}
      className="inline-flex"
    >
      <Popup.Trigger>
        {(setTriggerRef) => (
          <button
            ref={(element) => bindElement(element, () => setTriggerRef)}
            class={cn(
              'glass-control inline-flex min-h-11 max-w-[min(100vw-10rem,320px)] items-center gap-1.5 rounded-[10px] px-3 py-1.5 font-semibold text-sm lg:min-h-0',
              model.isBranchPickerOpen &&
                'border-[var(--glass-accent)] bg-[var(--glass-selected)] text-[var(--glass-accent)]',
            )}
            type="button"
            onClick={model.toggleBranchPicker}
            aria-expanded={model.isBranchPickerOpen}
            aria-haspopup="listbox"
          >
            <span class="min-w-0 truncate">
              {model.branchRef ?? t('files.branch')}
            </span>
            <svg
              aria-hidden="true"
              class="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path d="M4.427 6.427a.75.75 0 0 1 1.06 0L8 8.94l2.513-2.513a.75.75 0 1 1 1.06 1.06l-3.043 3.043a.75.75 0 0 1-1.06 0L4.427 7.487a.75.75 0 0 1 0-1.06Z" />
            </svg>
          </button>
        )}
      </Popup.Trigger>

      <Popup.Panel
        ariaLabel={t('files.branches')}
        className="w-[320px] overflow-auto p-1"
        floating
      >
        {model.isBranchesLoading && (
          <p class="px-3 py-2 text-slate-500 text-sm">
            {t('files.loadingBranches')}
          </p>
        )}

        {model.branchesStatus && !model.isBranchesLoading && (
          <p
            class={cn(
              'px-3 py-2 text-sm',
              model.branchesStatus.error
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-fg-muted',
            )}
          >
            {model.branchesStatus.message}
          </p>
        )}

        {!model.isBranchesLoading &&
          !model.branchesStatus &&
          model.branchOptions.length === 0 && (
            <p class="px-3 py-2 text-slate-500 text-sm">
              {t('files.noBranchesFound')}
            </p>
          )}

        <div class="max-h-64 overflow-y-auto" role="listbox">
          {model.branchOptions.map((branch) => {
            const isSelected = model.branchRef === branch.name;
            return (
              <button
                class={cn(
                  'flex w-full items-center border-none px-3 py-2 text-left text-sm transition',
                  isSelected
                    ? 'bg-brand-tint font-semibold text-brand-ink hover:bg-brand-selection'
                    : 'bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800',
                )}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => model.selectBranch(branch.name)}
              >
                <span class="min-w-0 truncate">{branch.name}</span>
                {branch.default && (
                  <span class="ml-2 shrink-0 font-normal text-slate-400 text-xs">
                    {t('files.default')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Popup.Panel>
    </Popup>
  );
};
