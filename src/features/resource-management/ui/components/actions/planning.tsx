import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ChevronRight, Flag, Picture, Tag } from '@/shared/lib/solid/icons';
import { ResourceBadges } from '../../../badges/ui';
import { ResourceLabels } from '../../../labels/ui';
import { ResourceMilestones } from '../../../milestones/ui';
import type { Navigate } from '../../../model/navigation/related';
import { ResourceVM } from '../../../model/vm';

const tools = [
  {
    id: 'labels',
    prefix: 'resourceLabels',
    Icon: Tag,
    Content: ResourceLabels,
  },
  {
    id: 'milestones',
    prefix: 'milestones',
    Icon: Flag,
    Content: ResourceMilestones,
  },
  { id: 'badges', prefix: 'badges', Icon: Picture, Content: ResourceBadges },
] as const;

export function PlanningActions(props: { navigate: Navigate }) {
  const model = useViewModel(ResourceVM);
  const [open, setOpen] = createSignal<(typeof tools)[number]['id']>();
  const close = () => setOpen(undefined);
  const navigate: Navigate = (action) => {
    close();
    props.navigate(action);
  };
  return (
    <Show when={model.resource} keyed>
      {(resource) => (
        <For each={tools}>
          {({ id, prefix, Icon, Content }) => (
            <>
              <button
                type="button"
                class="resource-action"
                data-manage-labels={id === 'labels' || undefined}
                data-manage-milestones={id === 'milestones' || undefined}
                data-manage-badges={id === 'badges' || undefined}
                aria-haspopup="dialog"
                onClick={() => setOpen(id)}
              >
                <Icon aria-hidden="true" />
                <span class="grid min-w-0 gap-1">
                  {t(`${prefix}.title`)}
                  <span class="gh-hint">{t(`${prefix}.entry`)}</span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="ms-auto text-fg-muted"
                />
              </button>
              <Show when={open() === id}>
                <Content
                  connection={model.payload.connection}
                  id={resource.id}
                  kind={resource.kind}
                  fullPath={resource.fullPath}
                  onClose={close}
                  navigate={navigate}
                />
              </Show>
            </>
          )}
        </For>
      )}
    </Show>
  );
}
