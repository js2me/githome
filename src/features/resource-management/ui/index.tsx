import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, Show } from 'solid-js';
import type { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import type { ManagementAccess } from '@/shared/api/gitlab/endpoints/projects/management-access';
import { t } from '@/shared/lib/i18n';
import { Gear } from '@/shared/lib/solid/icons';
import type { Creation } from '../model/sections';
import type { Subject } from '../model/vm';
import { CreateMenu } from './components/create-menu';
import { ResourceDialog } from './components/dialog';
import './management.css';

export function ResourceManagement(props: {
  subject?: Subject;
  canCreate?: boolean;
  access?: ManagementAccess;
}) {
  const { globals } = useViewModel<WorkspaceVM>();
  const [open, setOpen] = createSignal<Creation | 'manage'>();
  const connection = () => globals.stores.settings.activeConnection;
  const key = () =>
    JSON.stringify([
      connection()?.id,
      connection()?.credentialsRevision,
      connection()?.gitlabUrl,
      props.subject?.kind,
      props.subject?.id,
      open(),
    ]);
  const label = () =>
    t(
      props.subject?.kind === 'groups'
        ? 'management.group'
        : 'management.project',
    );
  return (
    <Show when={connection()}>
      <Show when={props.subject}>
        <button
          type="button"
          title={label()}
          aria-label={label()}
          aria-haspopup="dialog"
          class="gh-btn"
          onClick={() => setOpen('manage')}
        >
          <Gear aria-hidden="true" />
          <span class="hidden sm:inline">{label()}</span>
        </button>
      </Show>
      <Show
        when={
          !props.subject || (props.subject.kind === 'groups' && props.canCreate)
        }
      >
        <CreateMenu
          inGroup={!!props.subject}
          access={props.access}
          onSelect={setOpen}
        />
      </Show>
      <Show when={open() && key()} keyed>
        {(_key) => {
          const initial = open();
          return (
            <ResourceDialog
              connection={connection()!}
              subject={props.subject}
              initialAction={initial === 'manage' ? undefined : initial}
              close={() => setOpen(undefined)}
            />
          );
        }}
      </Show>
    </Show>
  );
}
