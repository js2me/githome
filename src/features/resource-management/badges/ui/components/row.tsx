import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import type { Badge } from '@/shared/api/gitlab/endpoints/projects/badges/contracts';
import { t } from '@/shared/lib/i18n';
import { ChevronDown, Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { badgeName, hosts } from '../../model/list';
import { BadgesVM } from '../../model/vm';
import { BadgePreview } from './preview';

export function BadgeRow(props: { item: Badge }) {
  const model = useViewModel(BadgesVM);
  const item = props.item;
  const id = createUniqueId();
  const expanded = () => model.expanded === item.id;
  return (
    <article
      class="plan-row"
      data-badge-id={item.id}
      aria-label={badgeName(item)}
    >
      <div class="plan-summary">
        <button
          type="button"
          class="plan-toggle"
          data-badge-details
          aria-controls={id}
          aria-expanded={expanded()}
          aria-label={`${t('badges.details')} · ${badgeName(item)}`}
          onClick={(event) => {
            const row = event.currentTarget.closest('article');
            model.expand(item);
            if (expanded())
              queueMicrotask(() => row?.scrollIntoView({ block: 'nearest' }));
          }}
        >
          <ChevronDown
            className="size-4 shrink-0 text-fg-muted"
            aria-hidden="true"
          />
          <span class="grid min-w-0 gap-1">
            <strong class="font-semibold">
              <bdi>{badgeName(item)}</bdi>
            </strong>
            <span class="gh-hint">
              {[
                t(
                  item.own
                    ? model.scope.kind === 'projects'
                      ? 'resourceLabels.project'
                      : 'resourceLabels.group'
                    : 'resourceLabels.source',
                ),
                ...hosts(item),
              ].join(' · ')}
            </span>
          </span>
        </button>
        <Show when={model.editable(item)}>
          <button
            type="button"
            class="gh-btn gh-btn-quiet gh-btn-icon"
            title={t('badges.edit')}
            aria-label={`${t('badges.edit')} · ${badgeName(item)}`}
            data-badge-edit
            disabled={!model.writable}
            onClick={() => model.start(item)}
          >
            <Pencil aria-hidden="true" />
          </button>
        </Show>
      </div>
      <div id={id} class="plan-detail" hidden={!expanded()}>
        <Show when={expanded()}>
          <Show
            when={item.fields}
            keyed
            fallback={<span class="gh-hint">{t('badges.blocked')}</span>}
          >
            {(fields) => (
              <>
                <dl class="grid gap-1">
                  <dt class="gh-hint">{t('badges.link')}</dt>
                  <dd>
                    <code>{fields.link}</code>
                  </dd>
                  <dt class="gh-hint mt-1">{t('badges.image')}</dt>
                  <dd>
                    <code>{fields.image}</code>
                  </dd>
                </dl>
                <Show
                  when={item.preview}
                  keyed
                  fallback={<p class="gh-hint">{t('badges.templateOnly')}</p>}
                >
                  {(preview) => (
                    <BadgePreview preview={preview} name={badgeName(item)} />
                  )}
                </Show>
              </>
            )}
          </Show>
          <Show when={!item.own}>
            <p class="gh-hint">{t('badges.inheritedHint')}</p>
            <Show when={model.report?.access.parent} keyed>
              {(parent) => (
                <button
                  type="button"
                  class="gh-btn"
                  data-badge-parent
                  disabled={!model.writable}
                  onClick={() => model.openParent(item)}
                >
                  {t('resourceLabels.parent', { path: parent.fullPath })}
                </button>
              )}
            </Show>
          </Show>
          <Show when={model.editable(item)}>
            <button
              type="button"
              data-badge-delete
              class="gh-btn gh-btn-quiet gh-btn-danger"
              disabled={!model.writable}
              onClick={() => model.start(item, true)}
            >
              <TrashBin aria-hidden="true" />
              {t('management.delete')}
            </button>
          </Show>
        </Show>
      </div>
    </article>
  );
}
