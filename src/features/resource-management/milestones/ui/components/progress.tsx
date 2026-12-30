import { useViewModel } from 'mobx-view-model-solid';
import { createResource, onCleanup, Show } from 'solid-js';
import type { Milestone } from '@/shared/api/gitlab/endpoints/projects/milestones/contracts';
import { milestoneProgress } from '@/shared/api/gitlab/endpoints/projects/milestones/read';
import { t } from '@/shared/lib/i18n';
import { MilestonesVM } from '../../model/vm';
export function MilestoneProgress(props: { item: Milestone }) {
  const model = useViewModel(MilestonesVM);
  const request = new AbortController();
  onCleanup(() => request.abort());
  const [stats] = createResource(async () => {
    const actor = model.report?.access.actor;
    if (!actor || !model.current || !model.online) return;
    return milestoneProgress(
      model.scope,
      actor,
      props.item,
      request.signal,
    ).catch(() => undefined);
  });
  return (
    <Show when={stats()} keyed>
      {(counts) => (
        <label class="gh-field w-full">
          <span class="flex justify-between gap-3">
            {t('milestones.issues')}
            <span class="tabular-nums">
              {counts.closed} / {counts.total}
            </span>
          </span>
          <Show when={counts.total > 0}>
            <progress
              class="h-2 w-full overflow-hidden rounded-full"
              value={counts.closed}
              max={counts.total}
            />
          </Show>
        </label>
      )}
    </Show>
  );
}
