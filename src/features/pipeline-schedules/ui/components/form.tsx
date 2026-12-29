import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import type { Schedule } from '../../model/api';
import { SchedulesVM } from '../../model/vm';

const input = 'glass-input rounded-md p-2 text-sm';
export function ScheduleForm(props: { schedule?: Schedule }) {
  const model = useViewModel(SchedulesVM);
  const item = props.schedule;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        model.save(new FormData(event.currentTarget));
      }}
    >
      <fieldset
        disabled={model.busy}
        class="my-3 grid gap-3 text-xs sm:grid-cols-2"
      >
        <label class="grid gap-1">
          {t('review.description')}
          <input
            required
            class={input}
            name="description"
            value={item?.description ?? ''}
          />
        </label>
        <label class="grid gap-1">
          {t('pipelines.branchOrTag')}
          <input
            required
            class={input}
            name="ref"
            value={item?.ref ?? model.payload.defaultBranch}
          />
        </label>
        <label class="grid gap-1">
          Cron
          <input
            required
            class={input}
            name="cron"
            placeholder="0 9 * * 1-5"
            value={item?.cron ?? ''}
          />
        </label>
        <label class="grid gap-1">
          {t('schedule.timezone')}
          <input
            required
            class={input}
            name="timezone"
            value={item?.cron_timezone ?? 'UTC'}
          />
        </label>
        <label class="flex items-center gap-2">
          <input name="active" type="checkbox" checked={item?.active ?? true} />
          {t('environments.active')}
        </label>
        <div class="flex justify-end gap-2">
          <button
            type="button"
            class="glass-control rounded-md p-2"
            onClick={model.reset}
          >
            {t('common.cancel')}
          </button>
          <button type="submit" class="glass-primary rounded-md p-2">
            {t('common.save')}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
