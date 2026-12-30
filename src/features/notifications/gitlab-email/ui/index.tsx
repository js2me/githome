import { useViewModel } from 'mobx-view-model-solid';
import { createEffect, createSignal, Show } from 'solid-js';
import type { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  type EmailScope,
  keyFor,
} from '@/shared/api/gitlab/endpoints/projects/notification-settings/contracts';
import { t } from '@/shared/lib/i18n';
import { Bell } from '@/shared/lib/solid/icons';
import { type EmailResource, emailScope } from '../model/subject';
import { EmailDialog } from './components/dialog';

export function GitLabEmail(props: {
  resource: EmailResource | null | undefined;
}) {
  const { globals } = useViewModel<WorkspaceVM>();
  const [opened, setOpened] = createSignal<EmailScope>();
  const current = () =>
    emailScope(globals.stores.settings.activeConnection, props.resource);
  const open = () => {
    const scope = current();
    if (scope) setOpened({ ...scope, connection: { ...scope.connection } });
  };
  createEffect(() => {
    const active = opened();
    if (!active) return;
    const next = current();
    if (
      !next ||
      keyFor(next) !== keyFor(active) ||
      next.connection.gitToken !== active.connection.gitToken
    )
      setOpened(undefined);
  });
  return (
    <Show when={current()}>
      <button
        type="button"
        class="gh-btn gh-btn-icon"
        data-gitlab-email
        aria-label={t('gitlabEmail.title')}
        title={t('gitlabEmail.title')}
        aria-haspopup="dialog"
        onClick={open}
      >
        <Bell aria-hidden="true" />
      </button>
      <Show when={opened()} keyed>
        {(scope) => (
          <EmailDialog scope={scope} onClose={() => setOpened(undefined)} />
        )}
      </Show>
    </Show>
  );
}
