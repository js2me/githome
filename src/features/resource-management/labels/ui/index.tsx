import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { PlanningDialog } from '../../ui/components/planning/dialog';
import { PlanningList } from '../../ui/components/planning/list';
import { filters } from '../model/list';
import { LabelsVM } from '../model/vm';
import { LabelEditor } from './components/editor';
import { LabelReview } from './components/review';
import { LabelRow } from './components/row';

export const ResourceLabels = withPropsViewModel(LabelsVM, ({ model }) => (
  <PlanningDialog kind="labels">
    <Show when={model.main}>
      <PlanningList
        kind="label"
        options={filters.filter(
          (filter) => filter !== 'priority' || model.scope.kind === 'projects',
        )}
        label={(key) => `resourceLabels.${key}`}
      >
        <For each={model.visible}>{(item) => <LabelRow item={item} />}</For>
      </PlanningList>
    </Show>
    <Show when={model.draft}>
      <LabelEditor />
    </Show>
    <Show when={model.review}>
      <LabelReview />
    </Show>
  </PlanningDialog>
));
