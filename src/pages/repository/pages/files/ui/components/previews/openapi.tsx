import { createMemo, createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { OpenApiDocument } from '../../../model/previews/formats/openapi';
import { ApiOperation } from './operation';

export function ApiPreview(props: {
  data: OpenApiDocument;
  operationIds: boolean;
}) {
  const [search, setSearch] = createSignal('');
  const [method, setMethod] = createSignal('');
  const methods = createMemo(() =>
    Array.from(new Set(props.data.routes.map((route) => route.method))),
  );
  const routes = createMemo(() => {
    const term = search().trim().toLowerCase();
    return props.data.routes.filter(
      (route) =>
        (!method() || route.method === method()) &&
        (!term ||
          [route.path, route.method, route.summary, route.operationId].some(
            (text) => text.toLowerCase().includes(term),
          )),
    );
  });
  return (
    <article class="grid min-w-0 gap-3" data-preview-api>
      <header class="flex min-w-0 flex-wrap items-baseline gap-2">
        <h2 class="wrap-anywhere font-semibold text-lg">{props.data.title}</h2>
        <span class="gh-hint">{props.data.release}</span>
        <code class="ms-auto text-fg-muted text-xs">
          OpenAPI {props.data.version}
        </code>
      </header>
      <Show when={props.data.description}>
        <p class="wrap-anywhere whitespace-pre-wrap">
          {props.data.description}
        </p>
      </Show>
      <For each={props.data.servers}>
        {(url) => (
          <code class="wrap-anywhere text-fg-muted text-xs">{url}</code>
        )}
      </For>
      <Show when={props.data.host}>
        <code class="wrap-anywhere text-fg-muted text-xs">
          {props.data.host}
        </code>
      </Show>
      <div class="flex min-w-0 flex-wrap gap-2">
        <input
          class="gh-input min-w-0 flex-[1_1_12rem]"
          type="search"
          placeholder={t('preview.search')}
          aria-label={t('preview.search')}
          value={search()}
          onInput={(e) => setSearch(e.currentTarget.value)}
        />
        <select
          class="gh-input w-auto!"
          aria-label={t('preview.method')}
          value={method()}
          onChange={(e) => setMethod(e.currentTarget.value)}
        >
          <option value="">{t('preview.methods')}</option>
          <For each={methods()}>
            {(name) => <option value={name}>{name}</option>}
          </For>
        </select>
      </div>
      <div class="grid min-w-0 gap-1.5">
        <For
          each={routes()}
          fallback={<p class="gh-hint">{t('preview.noRoutes')}</p>}
        >
          {(route) => (
            <ApiOperation route={route} operationIds={props.operationIds} />
          )}
        </For>
      </div>
    </article>
  );
}
