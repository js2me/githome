import { withPropsViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Xmark } from '@/shared/lib/solid/icons';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { AccountSwitcherVM } from '../model/vm';
import { ConnectionButton } from './components/accounts/connection-button';
export const AccountSwitcher = withPropsViewModel(
  AccountSwitcherVM,
  ({ model }) => {
    const id = createUniqueId();
    return (
      <>
        {(() => {
          if (!model.settings.activeSession) return null;
          return (
            <>
              <ConnectionButton
                placement="trigger"
                showProfile={model.payload.showProfile}
                session={model.settings.activeSession}
                expanded={model.isOpen}
                controls={id}
                onClick={model.open}
              />
              <GlassDialog
                id={id}
                ref={model.dialog}
                onClose={model.onClose}
                aria-labelledby={`${id}-title`}
                className="max-h-[calc(100dvh-2rem)] w-[min(24rem,calc(100%-2rem))] overflow-y-auto p-4"
              >
                <div class="mb-3 flex items-center justify-between gap-3">
                  <h2 id={`${id}-title`} class="font-semibold text-lg">
                    {t('forge.switchAccount')}
                  </h2>
                  <button
                    type="button"
                    class="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
                    aria-label={t('common.close')}
                    onClick={model.close}
                  >
                    <Xmark className="size-4" aria-hidden="true" />
                  </button>
                </div>
                {model.isOpen &&
                  model.settings.connectionOptions.map(({ id, label }) => (
                    <ConnectionButton
                      placement="list"
                      session={
                        model.settings.activeSession!.id === id
                          ? model.settings.activeSession
                          : null
                      }
                      fallbackLabel={label}
                      selected={model.settings.activeSession!.id === id}
                      onClick={() => model.select(id)}
                    />
                  ))}
              </GlassDialog>
            </>
          );
        })()}
      </>
    );
  },
);
