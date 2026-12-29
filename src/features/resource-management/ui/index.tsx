import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import type { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { t } from '@/shared/lib/i18n';
import { Gear, Plus } from '@/shared/lib/solid/icons';
import type { Subject } from '../model/vm';
import { ResourceDialog } from './components/dialog';

export function ResourceManagement(props: { subject?: Subject }) {
  const { globals } = useViewModel<WorkspaceVM>();
  const [open, setOpen] = createSignal(false);
  const connection = () => globals.stores.settings.activeConnection;
  const key = () =>
    JSON.stringify([
      connection()?.id,
      connection()?.credentialsRevision,
      connection()?.gitlabUrl,
      props.subject?.kind,
      props.subject?.id,
    ]);
  const label = () =>
    t(
      !props.subject
        ? 'management.new'
        : props.subject.kind === 'groups'
          ? 'management.group'
          : 'management.project',
    );
  return (
    <Show when={connection()}>
      <button
        type="button"
        title={label()}
        aria-label={label()}
        class="glass-control inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs"
        onClick={() => setOpen(true)}
      >
        {props.subject ? (
          <Gear className="size-4" aria-hidden="true" />
        ) : (
          <Plus className="size-4" aria-hidden="true" />
        )}
        <span class="hidden sm:inline">{label()}</span>
      </button>
      <Show when={open() && key()} keyed>
        <ResourceDialog
          connection={connection()!}
          subject={props.subject}
          close={() => setOpen(false)}
        />
      </Show>
    </Show>
  );
}
