import { observer } from 'mobx-react-lite';
import { useViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { ProtectionPanel } from './components/protection-panel';

export const ProjectSettingsPage = observer(function ProjectSettingsPage() {
  const { globals } = useViewModel<RepositoryPageVM>();
  const connection = globals.stores.settings.activeConnection;
  const projectId = Number(globals.routes.projectSettings.params?.projectId);
  if (!connection)
    return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
  if (!Number.isSafeInteger(projectId) || projectId <= 0)
    return (
      <StatusMessage error>
        {t('repository.couldNotLoadTheRepository')}
      </StatusMessage>
    );
  return (
    <ProtectionPanel
      key={`${connection.id}/${connection.credentialsRevision ?? ''}/${projectId}`}
      scope={{ connection, projectId }}
    />
  );
});
