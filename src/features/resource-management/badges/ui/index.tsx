import { withPropsViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { PlanningDialog } from '../../ui/components/planning/dialog';
import { PlanningList } from '../../ui/components/planning/list';
import { filters } from '../model/list';
import { BadgesVM } from '../model/vm';
import { BadgeEditor } from './components/editor';
import { BadgeReview } from './components/review';
import { BadgeRow } from './components/row';

export const ResourceBadges = withPropsViewModel(BadgesVM, ({ model }) => (
  <PlanningDialog kind="badges">
    <Show when={model.main}>
      <PlanningList
        kind="badge"
        options={filters.filter(
          (filter) => filter !== 'inherited' || model.scope.kind === 'projects',
        )}
        label={(key) => `resourceLabels.${key}`}
      >
        <For each={model.visible}>{(item) => <BadgeRow item={item} />}</For>
      </PlanningList>
    </Show>
    <Show when={model.draft}>
      <BadgeEditor />
    </Show>
    <Show when={model.review}>
      <BadgeReview />
    </Show>
  </PlanningDialog>
));
