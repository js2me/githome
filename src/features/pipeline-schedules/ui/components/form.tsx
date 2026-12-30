import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, createUniqueId, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import type { Schedule } from '../../model/api';
import { intervals, zones } from '../../model/presentation';
import { SchedulesVM } from '../../model/vm';

export function ScheduleForm(props: { schedule?: Schedule }) {
  const model = useViewModel(SchedulesVM);
  const item = props.schedule;
  const editable = () => model.access(item).save;
  const [cron, setCron] = createSignal(item?.cron ?? '0 0 * * *');
  const preset = () => intervals.find(([value]) => value === cron())?.[0] ?? '';
  const zoneList = createUniqueId();
  const refList = createUniqueId();
  const knownRefs = Array.from(
    new Set(
      [
        model.payload.project.default_branch ?? '',
        ...model.schedules.map((row) => row.ref),
      ].filter(Boolean),
    ),
  );
  let expression!: HTMLInputElement;
  return (
    <form
      ref={(element) => bindElement(element, () => model.form)}
      onInput={model.checkDraft}
      onChange={model.checkDraft}
      onSubmit={(e) => {
        e.preventDefault();
        model.save(new FormData(e.currentTarget));
      }}
    >
      <div class="gh-dialog-body">
        <fieldset disabled={model.busy} class="schedule-fields">
          <label class="gh-field">
            {t('review.description')}
            <input
              required
              class="gh-input"
              name="description"
              ref={(node) => {
                if (!window.matchMedia('(pointer: coarse)').matches)
                  queueMicrotask(() => node.focus());
              }}
              value={item?.description ?? ''}
            />
          </label>
          <label class="gh-field">
            {t('pipelines.branchOrTag')}
            <input
              required
              class="gh-input font-mono"
              name="ref"
              list={refList}
              value={item?.ref ?? model.payload.project.default_branch ?? ''}
            />
            <datalist id={refList}>
              <For each={knownRefs}>{(ref) => <option value={ref} />}</For>
            </datalist>
          </label>
          <div class="schedule-frequency">
            <label class="gh-field">
              {t('schedule.interval')}
              <select
                class="gh-input"
                value={preset()}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  if (value) setCron(value);
                  else {
                    setCron('');
                    expression.focus();
                  }
                }}
              >
                <For each={intervals}>
                  {([value, key]) => <option value={value}>{t(key)}</option>}
                </For>
                <option value="">{t('schedule.custom')}</option>
              </select>
            </label>
            <label class="gh-field">
              {t('schedule.timezone')}
              <input
                required
                class="gh-input"
                name="timezone"
                list={zoneList}
                value={item?.cron_timezone ?? 'UTC'}
              />
              <datalist id={zoneList}>
                <For each={zones(item?.cron_timezone)}>
                  {(zone) => <option value={zone} />}
                </For>
              </datalist>
            </label>
          </div>
          <label class="gh-field">
            Cron
            <input
              required
              ref={expression}
              class="gh-input font-mono"
              name="cron"
              placeholder="0 9 * * 1-5"
              value={cron()}
              onInput={(e) => setCron(e.currentTarget.value)}
            />
            <span class="gh-hint">{t('schedule.cronHint')}</span>
          </label>
          <label class="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              class="size-4 accent-brand"
              name="active"
              checked={item?.active ?? true}
            />
            {t('schedule.enable')}
          </label>
        </fieldset>
        {(model.error || !editable()) && (
          <p class="gh-error mt-3" role="alert">
            {model.error || t('schedule.forbidden')}
          </p>
        )}
      </div>
      <footer class="gh-dialog-foot">
        <button
          type="button"
          class="gh-btn"
          disabled={model.busy}
          onClick={() => model.dismiss('form')}
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          class="gh-btn gh-btn-primary"
          disabled={model.busy || model.stale || !editable()}
        >
          {t(model.busy ? 'common.loading' : 'common.save')}
        </button>
      </footer>
    </form>
  );
}
