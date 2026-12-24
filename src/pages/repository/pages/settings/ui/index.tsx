import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { MergeRequestAutoClose } from '@/features/merge-request-auto-close/ui';
import { RepositoryNotifications } from '@/features/notifications/repository/ui';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { ProtectionPanel } from './components/protection-panel';
import { SectionTabs } from './components/section-tabs';
export const ProjectSettingsPage = function ProjectSettingsPage() {
  const repository = useViewModel<RepositoryPageVM>();
  const connection = derived(
    () => repository.globals.stores.settings.activeConnection,
  );
  const projectId = derived(() =>
    Number(repository.globals.routes.projectSettings.params?.projectId),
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
        const key = `${connection.value.id}/${connection.value.credentialsRevision ?? ''}/${projectId.value}`;
        if (repository.settingsSection === 'protection')
          return (
            <For each={[key]}>
              {() => (
                <ProtectionPanel
                  scope={{
                    connection: connection.value!,
                    projectId: projectId.value,
                  }}
                />
              )}
            </For>
          );
        return (
          <div class="flex w-full min-w-0 flex-col items-start gap-4">
            <SectionTabs model={repository} />
            <div class="w-full min-w-0">
              {repository.settingsSection === 'auto-close' ? (
                <For each={[key]}>
                  {() => <MergeRequestAutoClose projectId={projectId.value} />}
                </For>
              ) : (
                <For each={[key]}>
                  {() => (
                    <RepositoryNotifications projectId={projectId.value} />
                  )}
                </For>
              )}
            </div>
          </div>
        );
      })()}
    </>
  );
};
