import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { MergeRequestAutoClose } from '@/features/merge-request-auto-close/ui';
import { RepositoryNotifications } from '@/features/notifications/repository/ui';
import { isResourceId } from '@/features/workspace-navigation/model/links/project-resource';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { ProtectionPanel } from './components/protection-panel';
import { SectionTabs } from './components/section-tabs';
export function ProjectSettingsPage() {
  const repository = useViewModel<RepositoryPageVM>();

  const projectId = () =>
    Number(repository.globals.routes.projectSettings.params?.projectId);
  return (
    <Show
      when={repository.globals.stores.settings.activeConnection}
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
          {repository.settingsSection === 'protection' ? (
            <ProtectionPanel scope={{ connection, projectId: projectId() }} />
          ) : (
            <div class="flex w-full min-w-0 flex-col items-start gap-4">
              <SectionTabs model={repository} />
              <div class="w-full min-w-0">
                {repository.settingsSection === 'auto-close' ? (
                  <MergeRequestAutoClose projectId={projectId()} />
                ) : (
                  <RepositoryNotifications projectId={projectId()} />
                )}
              </div>
            </div>
          )}
        </Show>
      )}
    </Show>
  );
}
