import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ConfirmDialog } from '@/shared/ui/confirm-dialog/ui';
import { SchedulesVM } from '../../model/vm';

const labels = {
  play: ['schedule.run', 'schedule.runHint'],
  take_ownership: ['schedule.take', 'schedule.takeHint'],
  delete: ['schedule.remove', 'schedule.removeHint'],
} as const;

export function ScheduleConfirm() {
  const model = useViewModel(SchedulesVM);
  return (
    <Show when={model.pending} keyed>
      {(change) => {
        const item = model.schedules.find((item) => item.id === change.id);
        const [action, help] = labels[change.kind];
        return (
          <ConfirmDialog
            title={`${t(action)} · #${change.id}`}
            confirmLabel={t(action)}
            danger={change.kind === 'delete'}
            blocked={model.busy || !item || !model.access(item)[change.kind]}
            onCancel={model.reset}
            onConfirm={() => void model.execute(change)}
          >
            <div class="mb-3 grid gap-1">
              <strong class="font-semibold">{item?.description}</strong>
              <code class="gh-hint">{item?.ref}</code>
            </div>
            <p>{t(help)}</p>
          </ConfirmDialog>
        );
      }}
    </Show>
  );
}
