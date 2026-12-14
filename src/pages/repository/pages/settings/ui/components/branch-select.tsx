import { Check, ChevronDown, CodeFork, Magnifier } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { Popup } from '@/shared/ui/popup/ui';
import type { SettingsVM } from '../../model/vm';

export const BranchSelect = observer(({ model }: { model: SettingsVM }) => {
  const { branches, draft } = model;
  const open = model.picker === 'branch';
  return (
    <Popup isOpen={open} onClose={model.closePicker} className="min-w-0">
      <Popup.Trigger>
        {(ref) => (
          <button
            type="button"
            ref={ref}
            className="glass-control flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-start"
            aria-labelledby="protected-branch-label branch-value"
            aria-expanded={open}
            aria-haspopup="dialog"
            onClick={() => model.togglePicker('branch')}
          >
            <CodeFork aria-hidden className="shrink-0" />
            <span id="branch-value" className="min-w-0 flex-1 truncate">
              {draft?.name || t('protection.choose')}
            </span>
            <ChevronDown aria-hidden />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        floating
        ariaLabel={t('files.branch')}
        className="flex w-[26rem] flex-col overflow-auto p-2! [--popup-max-height:22rem]"
      >
        <div className="relative mb-1">
          <Magnifier
            aria-hidden
            className="absolute start-2.5 top-2.5 text-fg-muted"
          />
          <input
            type="search"
            className="glass-input w-full rounded-lg py-2 ps-8 pe-2 text-sm"
            ref={model.focusInput}
            value={model.search}
            placeholder={t('protection.search')}
            aria-label={t('protection.search')}
            onChange={(e) => model.filter(e.currentTarget.value)}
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
        {branches.error ? (
          <button
            type="button"
            className="glass-control rounded-lg p-2"
            onClick={() => void branches.refetch()}
          >
            {String(branches.error)} · {t('common.retry')}
          </button>
        ) : branches.isLoading ? (
          <p className="p-2">{t('common.loading')}</p>
        ) : !model.choices.length ? (
          <p className="p-2 text-fg-muted">{t('files.noBranchesFound')}</p>
        ) : (
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            {model.choices.map((name) => (
              <button
                type="button"
                key={name}
                data-branch={name}
                aria-pressed={draft?.name === name}
                className="flex w-full items-center gap-2 rounded-lg p-2 text-start text-sm hover:bg-[var(--glass-hover)]"
                onClick={() => model.chooseBranch(name)}
              >
                <CodeFork className="shrink-0 text-fg-muted" aria-hidden />
                <span className="flex-1 break-all">{name}</span>
                {draft?.name === name && <Check aria-hidden />}
              </button>
            ))}
          </div>
        )}
      </Popup.Panel>
    </Popup>
  );
});
