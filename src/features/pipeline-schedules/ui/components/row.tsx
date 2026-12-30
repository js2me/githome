import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  Clock,
  CodeFork,
  EllipsisVertical,
  Pencil,
  Person,
  Play,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import type { Schedule } from '../../model/api';
import { frequency, nextRun } from '../../model/presentation';
import { SchedulesVM } from '../../model/vm';

export function ScheduleRow(props: { item: Schedule }) {
  const model = useViewModel(SchedulesVM);
  const item = props.item;
  const access = () => model.access(item);
  const [open, setOpen] = createSignal(false);
  const close = () => setOpen(false);
  const name = () => `${t('common.actions')} · #${item.id}`;
  let trigger!: HTMLButtonElement;
  let options!: HTMLDivElement;
  const request = (kind: 'play' | 'take_ownership' | 'delete') => {
    if (open()) {
      close();
      trigger.focus({ preventScroll: true });
    }
    model.reset();
    model.pending = { kind, id: item.id };
  };
  return (
    <article class="schedule-row">
      <div class="min-w-0">
        <div class="schedule-title">
          <h3>{item.description}</h3>
          <span data-active={item.active}>
            {t(item.active ? 'schedule.enabled' : 'schedule.paused')}
          </span>
        </div>
        <div class="schedule-meta">
          <span title={item.ref}>
            <CodeFork aria-hidden="true" />
            <code>{item.ref.replace(/^refs\/(heads|tags)\//, '')}</code>
          </span>
          <span title={item.cron}>
            <Clock aria-hidden="true" />
            {frequency(item.cron)} · {item.cron_timezone}
          </span>
        </div>
        <div class="schedule-meta">
          <span>#{item.id}</span>
          {item.owner && <span>@{item.owner.username}</span>}
          <Show when={nextRun(item)}>
            {(when) => (
              <span>
                {t('schedule.next')} ·{' '}
                <time datetime={item.next_run_at ?? undefined}>{when()}</time>
              </span>
            )}
          </Show>
        </div>
      </div>
      <Show when={access().play}>
        <div class="schedule-actions">
          <button
            type="button"
            class="gh-btn gh-btn-icon gh-btn-quiet"
            title={t('schedule.run')}
            aria-label={`${t('schedule.run')} · #${item.id}`}
            onClick={() => request('play')}
          >
            <Play aria-hidden="true" />
          </button>
          <Show when={access().save}>
            <button
              type="button"
              data-edit-schedule={item.id}
              class="gh-btn gh-btn-icon gh-btn-quiet"
              title={t('schedule.edit')}
              aria-label={`${t('schedule.edit')} · #${item.id}`}
              onClick={() => {
                model.reset();
                model.editing = item;
              }}
            >
              <Pencil aria-hidden="true" />
            </button>
          </Show>
          <Show when={access().take_ownership || access().delete}>
            <Popup isOpen={open()} onClose={close}>
              <Popup.Trigger>
                {(setRef) => (
                  <button
                    type="button"
                    class="gh-btn gh-btn-icon gh-btn-quiet"
                    aria-label={name()}
                    title={t('common.actions')}
                    ref={(node) => {
                      trigger = node;
                      bindElement(node, () => setRef);
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={open()}
                    onClick={() => {
                      setOpen(!open());
                      queueMicrotask(() => {
                        if (open())
                          options
                            ?.querySelector('button')
                            ?.focus({ preventScroll: true });
                      });
                    }}
                  >
                    <EllipsisVertical aria-hidden="true" />
                  </button>
                )}
              </Popup.Trigger>
              <Popup.Panel
                floating
                ariaLabel={name()}
                className="schedule-options"
              >
                <div
                  ref={options}
                  onFocusOut={(e) => {
                    if (
                      e.relatedTarget &&
                      e.relatedTarget !== trigger &&
                      !e.currentTarget.contains(e.relatedTarget as Node)
                    )
                      close();
                  }}
                >
                  <Show when={access().take_ownership}>
                    <button
                      type="button"
                      class="gh-btn gh-btn-quiet"
                      onClick={() => request('take_ownership')}
                    >
                      <Person aria-hidden="true" />
                      {t('schedule.take')}
                    </button>
                  </Show>
                  <Show when={access().delete}>
                    <button
                      type="button"
                      class="gh-btn gh-btn-quiet gh-btn-danger"
                      onClick={() => request('delete')}
                    >
                      <TrashBin aria-hidden="true" />
                      {t('schedule.remove')}
                    </button>
                  </Show>
                </div>
              </Popup.Panel>
            </Popup>
          </Show>
        </div>
      </Show>
    </article>
  );
}
