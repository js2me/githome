import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import type { Label } from '@/shared/api/gitlab/endpoints/projects/labels/contracts';
import { t } from '@/shared/lib/i18n';
import {
  ArrowUpToLine,
  Bell,
  ChevronDown,
  CircleExclamation,
  CodePullRequest,
  Pencil,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { RelatedLinks } from '../../../ui/components/related';
import { preview } from '../../model/draft';
import { LabelsVM } from '../../model/vm';

export function LabelRow(props: { item: Label }) {
  const model = useViewModel(LabelsVM);
  const id = createUniqueId();
  const item = props.item;
  const expanded = () => model.expanded === item.id;
  const project = () => model.scope.kind === 'projects';
  const subscription = () =>
    t(
      project()
        ? item.subscribed
          ? 'resourceLabels.projectUnsubscribe'
          : 'resourceLabels.projectSubscribe'
        : item.subscribed
          ? 'resourceLabels.groupUnsubscribe'
          : 'resourceLabels.groupSubscribe',
    );
  const meta = () =>
    item.own
      ? t(project() ? 'resourceLabels.project' : 'resourceLabels.group')
      : t('resourceLabels.source');
  return (
    <article class="label-row" data-label-id={item.id} aria-label={item.name}>
      <div class="label-summary">
        <button
          class="label-toggle"
          type="button"
          data-label-details
          aria-label={`${t('resourceLabels.details')} · ${item.name}`}
          aria-expanded={expanded()}
          aria-controls={id}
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
          <span class="grid min-w-0 justify-items-start gap-1.5">
            <span class="label-chip" style={preview(item.color)}>
              <bdi>{item.name}</bdi>
            </span>
            <span class="label-info gh-hint">
              <span>{meta()}</span>
              {item.archived && <strong>{t('resourceLabels.archived')}</strong>}
              {item.priority !== null && (
                <span
                  class="label-priority"
                  title={t('resourceLabels.priorityField')}
                >
                  ↑ {item.priority}
                </span>
              )}
              {item.issues !== undefined && (
                <span
                  title={t('resourceLabels.issues')}
                  aria-label={`${t('resourceLabels.issues')} · ${item.issues}`}
                >
                  <CircleExclamation aria-hidden="true" />
                  {item.issues}
                </span>
              )}
              {item.merges !== undefined && (
                <span
                  title={t('resourceLabels.merges')}
                  aria-label={`${t('resourceLabels.merges')} · ${item.merges}`}
                >
                  <CodePullRequest aria-hidden="true" />
                  {item.merges}
                </span>
              )}
            </span>
          </span>
        </button>
        <div class="flex items-center gap-1">
          <Show when={model.subscribable(item)}>
            <button
              type="button"
              data-label-subscribe
              class="gh-btn gh-btn-quiet gh-btn-icon"
              title={subscription()}
              aria-pressed={item.subscribed}
              aria-label={`${subscription()} · ${item.name}`}
              disabled={!model.writable}
              onClick={() => void model.subscribe(item)}
            >
              <Bell aria-hidden="true" />
            </button>
          </Show>
          <Show when={model.editable(item)}>
            <button
              type="button"
              data-label-edit
              class="gh-btn gh-btn-quiet gh-btn-icon"
              title={t('resourceLabels.edit')}
              aria-label={`${t('resourceLabels.edit')} · ${item.name}`}
              disabled={!model.writable}
              onClick={() => model.start(item)}
            >
              <Pencil aria-hidden="true" />
            </button>
          </Show>
        </div>
      </div>
      <div id={id} hidden={!expanded()} class="label-detail">
        <Show when={expanded()}>
          {item.description && (
            <p class="whitespace-pre-wrap">
              <bdi>{item.description}</bdi>
            </p>
          )}
          <RelatedLinks
            scope={model.scope}
            filter="labels"
            name={item.name}
            counts={item}
            navigate={model.payload.navigate}
          />
          <Show when={!item.own}>
            <p class="gh-hint">{t('resourceLabels.inheritedHint')}</p>
            <Show when={model.report?.access.parent} keyed>
              {(parent) => (
                <button
                  type="button"
                  class="gh-btn"
                  data-label-parent
                  disabled={!model.writable}
                  onClick={() => model.openParent(item)}
                >
                  {t('resourceLabels.parent', { path: parent.fullPath })}
                </button>
              )}
            </Show>
          </Show>
          <div class="label-options">
            <Show when={model.subscribable(item)}>
              <button
                type="button"
                class="gh-btn"
                data-label-toggle
                disabled={!model.writable}
                onClick={() => void model.subscribe(item)}
              >
                <Bell aria-hidden="true" />
                {subscription()}
              </button>
            </Show>
            <Show when={model.promotable(item)}>
              <button
                type="button"
                class="gh-btn"
                data-label-promote
                disabled={!model.writable}
                onClick={() => model.confirm(item, 'promote')}
              >
                <ArrowUpToLine aria-hidden="true" />
                {t('resourceLabels.promote')}
              </button>
            </Show>
            <Show when={model.editable(item) && !item.locked}>
              <button
                type="button"
                class="gh-btn gh-btn-quiet gh-btn-danger"
                data-label-delete
                disabled={!model.writable}
                onClick={() => model.confirm(item, 'delete')}
              >
                <TrashBin aria-hidden="true" />
                {t('management.delete')}
              </button>
            </Show>
          </div>
        </Show>
      </div>
    </article>
  );
}
