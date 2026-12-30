import { For, Match, Show, Switch } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { Notebook } from '../../../model/previews/formats/notebook';
import { staticMarkdown } from '../../../model/previews/static-markdown';

export function NotebookPreview(props: { data: Notebook }) {
  return (
    <article class="repository-notebook" data-preview-notebook>
      <header class="flex flex-wrap items-baseline gap-2">
        <h2 class="font-semibold text-base">Jupyter</h2>
        <span class="gh-hint">{props.data.language}</span>
        <span class="gh-hint ms-auto">
          {t('preview.cells', { count: props.data.cells.length })}
        </span>
      </header>
      <p class="gh-hint">{t('preview.saved')}</p>
      <For each={props.data.cells}>
        {(cell) => (
          <Show
            when={cell.kind !== 'markdown'}
            fallback={
              <div
                class="repository-static-markdown"
                ref={(node) =>
                  node.replaceChildren(staticMarkdown(cell.source))
                }
              />
            }
          >
            <section class="repository-notebook-cell">
              <Show when={cell.kind === 'code'}>
                <span class="gh-hint font-mono">In [{cell.count}]</span>
              </Show>
              <pre dir="ltr">{cell.source}</pre>
              <For each={cell.outputs}>
                {(out) => (
                  <div class="repository-notebook-output">
                    <Switch
                      fallback={
                        <pre
                          dir="ltr"
                          classList={{ 'text-danger-fg': out.type === 'error' }}
                        >
                          {out.content}
                        </pre>
                      }
                    >
                      <Match when={out.type === 'image'}>
                        <img
                          loading="lazy"
                          src={out.content}
                          alt={t('preview.output')}
                        />
                      </Match>
                      <Match when={out.type === 'unsupported'}>
                        <p class="gh-hint">{t('preview.hidden')}</p>
                      </Match>
                    </Switch>
                  </div>
                )}
              </For>
            </section>
          </Show>
        )}
      </For>
    </article>
  );
}
