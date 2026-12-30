import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronRight, Key } from '@/shared/lib/solid/icons';
import { DeployKeys } from '../../../deploy-keys/ui';
import { ResourceVM } from '../../../model/vm';
export function DeployKeysAction() {
  const model = useViewModel(ResourceVM);
  const [open, setOpen] = createSignal(false);
  return (
    <Show when={model.resource} keyed>
      {(resource) => (
        <>
          <button
            type="button"
            class="resource-action"
            data-deploy-keys
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <Key aria-hidden="true" />
            <span class="grid min-w-0 gap-1">
              {t('deployKeys.title')}
              <span class="gh-hint">{t('deployKeys.entry')}</span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="ms-auto text-fg-muted"
            />
          </button>
          <Show when={open()}>
            <DeployKeys
              connection={model.payload.connection}
              id={resource.id}
              fullPath={resource.fullPath}
              onClose={() => setOpen(false)}
            />
          </Show>
        </>
      )}
    </Show>
  );
}
