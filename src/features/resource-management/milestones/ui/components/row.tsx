import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import type { Milestone } from '@/shared/api/gitlab/endpoints/projects/milestones/contracts';
import { t } from '@/shared/lib/i18n';
import {
  ArrowUpToLine,
  Calendar,
  ChevronDown,
  CircleCheck,
  Pencil,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { RelatedLinks } from '../../../ui/components/related';
import { schedule, statusOf } from '../../model/list';
import { MilestonesVM } from '../../model/vm';
import { MilestoneProgress } from './progress';

export function MilestoneRow(props: { item: Milestone }) {
  const model = useViewModel(MilestonesVM);
  const id = createUniqueId();
  const item = props.item;
  const expanded = () => model.expanded === item.id;
  const status = statusOf(item);
  return (
    <article
      class="plan-row"
      data-milestone-id={item.id}
      aria-label={item.title}
    >
      <div class="plan-summary">
        <button
          type="button"
          class="plan-toggle"
          data-milestone-details
          aria-controls={id}
          aria-expanded={expanded()}
          aria-label={`${t('milestones.details')} · ${item.title}`}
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
          <span class="grid min-w-0 gap-1.5">
            <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <strong class="font-semibold">
                <bdi>{item.title}</bdi>
              </strong>
              <span
                class="rounded-md bg-[var(--glass-control)] px-1.5 py-0.5 font-medium text-xs"
                classList={{
                  'text-[var(--color-danger-fg)]': status === 'statusExpired',
                  'text-[var(--glass-accent)]': status === 'statusActive',
                  'text-fg-muted': status === 'statusClosed',
                }}
              >
                {t(`milestones.${status}`)}
              </span>
            </span>
            <span class="plan-info gh-hint">
              <span>
                <Calendar aria-hidden="true" />
                {schedule(item)}
              </span>
              {!item.own && <span>{t('resourceLabels.source')}</span>}
            </span>
          </span>
        </button>
        <Show when={model.editable(item)}>
          <button
            type="button"
            class="gh-btn gh-btn-quiet gh-btn-icon"
            title={t('milestones.edit')}
            aria-label={`${t('milestones.edit')} · ${item.title}`}
            data-milestone-edit
            disabled={!model.writable}
            onClick={() => model.start(item)}
          >
            <Pencil aria-hidden="true" />
          </button>
        </Show>
      </div>
      <div id={id} class="plan-detail" hidden={!expanded()}>
        <Show when={expanded()}>
          {item.description && (
            <p class="whitespace-pre-wrap">
              <bdi>{item.description}</bdi>
            </p>
          )}
          <MilestoneProgress item={item} />
          <RelatedLinks
            scope={model.scope}
            filter="milestone"
            name={item.title}
            navigate={model.payload.navigate}
          />
          <Show when={!item.own}>
            <p class="gh-hint">{t('milestones.inheritedHint')}</p>
            <Show when={model.report?.access.parent} keyed>
              {(parent) => (
                <button
                  type="button"
                  class="gh-btn"
                  data-milestone-parent
                  disabled={!model.writable}
                  onClick={() => model.openParent(item)}
                >
                  {t('resourceLabels.parent', { path: parent.fullPath })}
                </button>
              )}
            </Show>
          </Show>
          <Show when={model.editable(item)}>
            <div class="plan-options">
              <button
                type="button"
                class="gh-btn"
                data-milestone-state
                disabled={!model.writable}
                onClick={() =>
                  model.confirm(
                    item,
                    item.state === 'active' ? 'close' : 'activate',
                  )
                }
              >
                <CircleCheck aria-hidden="true" />
                {t(
                  item.state === 'active'
                    ? 'milestones.close'
                    : 'milestones.activate',
                )}
              </button>
              <Show when={model.promotable(item)}>
                <button
                  type="button"
                  class="gh-btn"
                  data-milestone-promote
                  disabled={!model.writable}
                  onClick={() => model.confirm(item, 'promote')}
                >
                  <ArrowUpToLine aria-hidden="true" />
                  {t('milestones.promote')}
                </button>
              </Show>
              <button
                type="button"
                class="gh-btn gh-btn-quiet gh-btn-danger"
                data-milestone-delete
                disabled={!model.writable}
                onClick={() => model.confirm(item, 'delete')}
              >
                <TrashBin aria-hidden="true" />
                {t('management.delete')}
              </button>
            </div>
          </Show>
        </Show>
      </div>
    </article>
  );
}
