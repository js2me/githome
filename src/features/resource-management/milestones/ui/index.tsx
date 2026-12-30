import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { PlanningDialog } from '../../ui/components/planning/dialog';
import { PlanningList } from '../../ui/components/planning/list';
import { filters } from '../model/list';
import { MilestonesVM } from '../model/vm';
import { MilestoneEditor } from './components/editor';
import { MilestoneReview } from './components/review';
import { MilestoneRow } from './components/row';

export const ResourceMilestones = withPropsViewModel(
  MilestonesVM,
  ({ model }) => (
    <PlanningDialog kind="milestones">
      <Show when={model.main}>
        <PlanningList
          kind="milestone"
          options={filters}
          label={(key) =>
            key === 'own' || key === 'inherited' || key === 'all'
              ? `resourceLabels.${key}`
              : `milestones.${key}`
          }
        >
          <For each={model.visible}>
            {(item) => <MilestoneRow item={item} />}
          </For>
        </PlanningList>
      </Show>
      <Show when={model.draft}>
        <MilestoneEditor />
      </Show>
      <Show when={model.review}>
        <MilestoneReview />
      </Show>
    </PlanningDialog>
  ),
);
