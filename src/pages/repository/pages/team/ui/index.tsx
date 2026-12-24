import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { TeamPanel } from './components/team-panel';
export const TeamPage = function TeamPage() {
  const { globals } = useViewModel<RepositoryPageVM>();

  const projectId = createMemo(() =>
    Number(globals.routes.team.params?.projectId),
  );
  return (
    <>
      {(() => {
        if (!globals.stores.settings.activeConnection)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (!Number.isSafeInteger(projectId()) || projectId() <= 0)
          return (
            <StatusMessage error>
              {t('repository.couldNotLoadTheRepository')}
            </StatusMessage>
          );
        return (
          <For
            each={[
              `${globals.stores.settings.activeConnection.id}/${globals.stores.settings.activeConnection.credentialsRevision ?? ''}/${projectId()}`,
            ]}
          >
            {() => (
              <TeamPanel
                scope={{
                  connection: globals.stores.settings.activeConnection!,
                  projectId: projectId(),
                }}
              />
            )}
          </For>
        );
      })()}
    </>
  );
};
