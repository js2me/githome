import { Xmark } from '@gravity-ui/icons';
import { withPropsViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { AccountSwitcherVM } from '../model/vm';
import { ConnectionButton } from './components/accounts/connection-button';

export const AccountSwitcher = withPropsViewModel(
  AccountSwitcherVM,
  ({ model }) => {
    const id = useId();
    const { activeSession, connectionOptions } = model.settings;
    if (!activeSession) return null;

    return (
      <>
        <ConnectionButton
          placement="trigger"
          showProfile={model.payload.showProfile}
          session={activeSession}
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
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id={`${id}-title`} className="font-semibold text-lg">
              {t('forge.switchAccount')}
            </h2>
            <button
              type="button"
              className="glass-control grid size-8 shrink-0 place-items-center rounded-lg"
              aria-label={t('common.close')}
              onClick={model.close}
            >
              <Xmark className="size-4" aria-hidden />
            </button>
          </div>
          {model.isOpen &&
            connectionOptions.map(({ id, label }) => (
              <ConnectionButton
                key={id}
                placement="list"
                session={activeSession.id === id ? activeSession : null}
                fallbackLabel={label}
                selected={activeSession.id === id}
                onClick={() => model.select(id)}
              />
            ))}
        </GlassDialog>
      </>
    );
  },
);
