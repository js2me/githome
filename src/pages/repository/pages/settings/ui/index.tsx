import { observer } from 'mobx-react-lite';
import { useViewModel } from 'mobx-view-model-react';
import { MergeRequestAutoClose } from '@/features/merge-request-auto-close/ui';
import { RepositoryNotifications } from '@/features/notifications/repository/ui';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { ProtectionPanel } from './components/protection-panel';
import { SectionTabs } from './components/section-tabs';

export const ProjectSettingsPage = observer(function ProjectSettingsPage() {
  const repository = useViewModel<RepositoryPageVM>();
  const { globals } = repository;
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
  const key = `${connection.id}/${connection.credentialsRevision ?? ''}/${projectId}`;
  if (repository.settingsSection === 'protection')
    return <ProtectionPanel key={key} scope={{ connection, projectId }} />;
  return (
    <div className="flex w-full min-w-0 flex-col items-start gap-4">
      <SectionTabs model={repository} />
      <div className="w-full min-w-0">
        {repository.settingsSection === 'auto-close' ? (
          <MergeRequestAutoClose key={key} projectId={projectId} />
        ) : (
          <RepositoryNotifications key={key} projectId={projectId} />
        )}
      </div>
    </div>
  );
});
