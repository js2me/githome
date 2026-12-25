import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { isResourceId } from '@/features/workspace-navigation/model/links/project-resource';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { TeamPanel } from './components/team-panel';
export function TeamPage() {
  const { globals } = useViewModel<RepositoryPageVM>();

  const projectId = () => Number(globals.routes.team.params?.projectId);
  return (
    <Show
      when={globals.stores.settings.activeConnection}
      keyed
      fallback={<StatusMessage>{t('common.connectToGitlab')}</StatusMessage>}
    >
      {(connection) => (
        <Show
          when={
            isResourceId(projectId()) &&
            `${projectId()}/${connection.credentialsRevision ?? ''}`
          }
          keyed
          fallback={
            <StatusMessage error>
              {t('repository.couldNotLoadTheRepository')}
            </StatusMessage>
          }
        >
          <TeamPanel
            scope={{
              connection,
              projectId: projectId(),
            }}
          />
        </Show>
      )}
    </Show>
  );
}
