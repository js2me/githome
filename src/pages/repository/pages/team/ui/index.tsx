import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { TeamPanel } from './components/team-panel';
export const TeamPage = function TeamPage() {
  const { globals } = useViewModel<RepositoryPageVM>();
  const connection = derived(() => globals.stores.settings.activeConnection);
  const projectId = derived(() =>
    Number(globals.routes.team.params?.projectId),
  );
  return (
    <>
      {(() => {
        if (!connection.value)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (!Number.isSafeInteger(projectId.value) || projectId.value <= 0)
          return (
            <StatusMessage error>
              {t('repository.couldNotLoadTheRepository')}
            </StatusMessage>
          );
        return (
          <For
            each={[
              `${connection.value.id}/${connection.value.credentialsRevision ?? ''}/${projectId.value}`,
            ]}
          >
            {() => (
              <TeamPanel
                scope={{
                  connection: connection.value!,
                  projectId: projectId.value,
                }}
              />
            )}
          </For>
        );
      })()}
    </>
  );
};
