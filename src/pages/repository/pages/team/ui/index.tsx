import { observer } from 'mobx-react-lite';
import { useViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { TeamPanel } from './components/team-panel';

export const TeamPage = observer(function TeamPage() {
  const { globals } = useViewModel<RepositoryPageVM>();
  const connection = globals.stores.settings.activeConnection;
  const projectId = Number(globals.routes.team.params?.projectId);
  if (!connection)
    return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
  if (!Number.isSafeInteger(projectId) || projectId <= 0)
    return (
      <StatusMessage error>
        {t('repository.couldNotLoadTheRepository')}
      </StatusMessage>
    );
  return (
    <TeamPanel
      key={`${connection.id}/${connection.credentialsRevision ?? ''}/${projectId}`}
      scope={{ connection, projectId }}
    />
  );
});
