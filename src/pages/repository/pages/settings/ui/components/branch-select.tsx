import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  Check,
  ChevronDown,
  CodeFork,
  Magnifier,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import { SettingsVM } from '../../model/vm';
export const BranchSelect = () => {
  const model = useViewModel(SettingsVM);

  const open = () => model.picker === 'branch';
  return (
    <Popup isOpen={open()} onClose={model.closePicker} className="min-w-0">
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={(element) => bindElement(element, () => ref)}
            class="glass-control flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-start"
            aria-labelledby="protected-branch-label branch-value"
            aria-expanded={open()}
            aria-haspopup="dialog"
            onClick={() => model.togglePicker('branch')}
          >
            <CodeFork aria-hidden="true" className="shrink-0" />
            <span id="branch-value" class="min-w-0 flex-1 truncate">
              {model.draft?.name || t('protection.choose')}
            </span>
            <ChevronDown aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={t('files.branch')}
        className="flex w-[26rem] flex-col overflow-auto p-2! [--popup-max-height:22rem]"
      >
        <div class="relative mb-1">
          <Magnifier
            aria-hidden="true"
            className="absolute start-2.5 top-2.5 text-fg-muted"
          />
          <input
            type="search"
            class="glass-input w-full rounded-lg py-2 ps-8 pe-2 text-sm"
            ref={(element) => bindElement(element, () => model.focusInput)}
            value={model.search}
            placeholder={t('protection.search')}
            aria-label={t('protection.search')}
            onInput={(e) => model.filter(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'Enter') {
                e.preventDefault();
                const first = e.currentTarget
                  .closest('[role=dialog]')
                  ?.querySelector<HTMLButtonElement>('[data-branch]');
                if (e.key === 'Enter') first?.click();
                else first?.focus();
              }
            }}
          />
        </div>
        {model.branches.error ? (
          <button
            type="button"
            class="glass-control rounded-lg p-2"
            onClick={() => void model.branches.refetch()}
          >
            {String(model.branches.error)} · {t('common.retry')}
          </button>
        ) : model.branches.isLoading ? (
          <p class="p-2">{t('common.loading')}</p>
        ) : !model.choices.length ? (
          <p class="p-2 text-fg-muted">{t('files.noBranchesFound')}</p>
        ) : (
          <div class="min-h-0 overflow-y-auto overscroll-contain">
            {model.choices.map((name) => (
              <button
                type="button"
                data-branch={name}
                aria-pressed={model.draft?.name === name}
                class="flex w-full items-center gap-2 rounded-lg p-2 text-start text-sm hover:bg-[var(--glass-hover)]"
                onClick={() => model.chooseBranch(name)}
              >
                <CodeFork
                  className="shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
                <span class="flex-1 break-all">{name}</span>
                {model.draft?.name === name && <Check aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
      </Popup.Panel>
    </Popup>
  );
};
