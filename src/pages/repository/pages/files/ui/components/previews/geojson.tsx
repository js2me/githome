import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { GeoDocument } from '../../../model/previews/formats/geojson';

export function GeoPreview(props: { data: GeoDocument }) {
  const [index, setIndex] = createSignal(0);
  const selected = () => props.data.features[index()];
  const coordinate = (n: number) => Number(n.toFixed(6));
  return (
    <section class="grid min-w-0 gap-3" data-preview-geojson>
      <div class="flex min-w-0 flex-wrap items-center gap-2">
        <h2 class="font-semibold">GeoJSON</h2>
        <select
          class="gh-input min-w-0 flex-[1_1_11rem]"
          aria-label={t('preview.feature')}
          value={String(index())}
          onChange={(e) => setIndex(Number(e.currentTarget.value))}
        >
          <For each={props.data.features}>
            {(item, i) => <option value={i()}>{item.name}</option>}
          </For>
        </select>
      </div>
      <svg
        class="repository-geo-map"
        viewBox="0 0 800 420"
        role="group"
        aria-label={t('preview.map')}
      >
        <For each={props.data.features}>
          {(item, i) => (
            <g
              role="button"
              tabindex="0"
              aria-pressed={i() === index()}
              aria-label={item.name}
              onClick={() => setIndex(i())}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIndex(i());
                }
              }}
            >
              <title>{item.name}</title>
              <For each={item.paths}>
                {(path) => (
                  <path
                    d={path.d}
                    data-kind={path.type}
                    fill-rule="evenodd"
                    vector-effect="non-scaling-stroke"
                  />
                )}
              </For>
            </g>
          )}
        </For>
      </svg>
      <div class="flex min-w-0 flex-wrap items-baseline justify-between gap-1">
        <p class="gh-hint">{t('preview.coordinates')}</p>
        <code class="wrap-anywhere text-xs">
          {coordinate(props.data.west)}, {coordinate(props.data.south)} →{' '}
          {coordinate(props.data.east)}, {coordinate(props.data.north)}
        </code>
      </div>
      <Show when={selected()?.properties.length}>
        <dl class="repository-geo-properties">
          <For each={selected().properties}>
            {([key, value]) => (
              <>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </>
            )}
          </For>
        </dl>
      </Show>
    </section>
  );
}
