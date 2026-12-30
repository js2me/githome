import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { ApiRoute } from '../../../model/previews/formats/openapi';

export function ApiOperation(props: {
  route: ApiRoute;
  operationIds: boolean;
}) {
  const op = props.route;
  const [expanded, setExpanded] = createSignal(false);
  return (
    <details
      class="repository-api-operation"
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary>
        <span class="repository-api-method" data-method={op.method}>
          {op.method}
        </span>
        <code
          class="wrap-anywhere min-w-0 font-semibold"
          classList={{ 'line-through': op.deprecated }}
        >
          {op.path}
        </code>
        <Show when={op.summary}>
          <span class="wrap-anywhere text-fg-muted">{op.summary}</span>
        </Show>
        <Show when={props.operationIds && op.operationId}>
          <code class="wrap-anywhere ms-auto text-xs">{op.operationId}</code>
        </Show>
      </summary>
      <Show when={expanded()}>
        <div class="wrap-anywhere grid min-w-0 gap-3 p-3">
          <Show when={!props.operationIds && op.operationId}>
            <code class="text-xs">{op.operationId}</code>
          </Show>
          <Show when={op.description}>
            <p class="whitespace-pre-wrap">{op.description}</p>
          </Show>
          <Show when={op.parameters.length}>
            <div class="grid min-w-0 gap-2">
              <h3 class="font-semibold">{t('preview.params')}</h3>
              <For each={op.parameters}>
                {(item) => (
                  <div>
                    <div class="flex min-w-0 flex-wrap items-baseline gap-x-2">
                      <code>{item.name}</code>
                      <span class="gh-hint">{item.location}</span>
                      <code class="gh-hint">{item.type}</code>
                      <Show when={item.required}>
                        <span class="gh-hint">{t('preview.required')}</span>
                      </Show>
                    </div>
                    <Show when={item.description}>
                      <p>{item.description}</p>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </Show>
          <Show when={op.body.length}>
            <div class="grid min-w-0 gap-1">
              <h3 class="font-semibold">{t('preview.body')}</h3>
              <For each={op.body}>
                {(item) => <code class="text-xs">{item}</code>}
              </For>
            </div>
          </Show>
          <Show when={op.responses.length}>
            <div class="grid min-w-0 gap-2">
              <h3 class="font-semibold">{t('preview.responses')}</h3>
              <For each={op.responses}>
                {(response) => (
                  <div class="flex flex-wrap items-baseline gap-x-2">
                    <code>{response.code}</code>
                    <span>{response.description}</span>
                    <code class="gh-hint">{response.type}</code>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>
    </details>
  );
}
