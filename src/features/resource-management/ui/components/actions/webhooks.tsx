import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronRight, PlugConnection } from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../../model/vm';
import { Webhooks } from '../../../webhooks/ui';

export function WebhookAction() {
  const model = useViewModel(ResourceVM);
  const [open, setOpen] = createSignal(false);
  return (
    <Show when={model.resource} keyed>
      {(resource) => (
        <>
          <button
            type="button"
            class="resource-action"
            data-webhooks
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
          >
            <PlugConnection aria-hidden="true" />
            <span class="grid min-w-0 gap-1">
              {t('hooks.title')}
              <span class="gh-hint">
                {t(
                  resource.kind === 'groups'
                    ? 'hooks.groupEntry'
                    : 'hooks.entry',
                )}
              </span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="ms-auto text-fg-muted"
            />
          </button>
          <Show when={open()}>
            <Webhooks
              connection={model.payload.connection}
              id={resource.id}
              kind={resource.kind}
              fullPath={resource.fullPath}
              onClose={() => setOpen(false)}
            />
          </Show>
        </>
      )}
    </Show>
  );
}
