import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { MergeRequestAutoClose } from '@/features/merge-request-auto-close/ui';
import { RepositoryNotifications } from '@/features/notifications/repository/ui';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { ProtectionPanel } from './components/protection-panel';
import { SectionTabs } from './components/section-tabs';
export const ProjectSettingsPage = function ProjectSettingsPage() {
  const repository = useViewModel<RepositoryPageVM>();

  const projectId = createMemo(() =>
    Number(repository.globals.routes.projectSettings.params?.projectId),
  );
  return (
    <>
      {(() => {
        if (!repository.globals.stores.settings.activeConnection)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (!Number.isSafeInteger(projectId()) || projectId() <= 0)
          return (
            <StatusMessage error>
              {t('repository.couldNotLoadTheRepository')}
            </StatusMessage>
          );
        const key = `${repository.globals.stores.settings.activeConnection.id}/${repository.globals.stores.settings.activeConnection.credentialsRevision ?? ''}/${projectId()}`;
        if (repository.settingsSection === 'protection')
          return (
            <For each={[key]}>
              {() => (
                <ProtectionPanel
                  scope={{
                    connection:
                      repository.globals.stores.settings.activeConnection!,
                    projectId: projectId(),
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
                  {() => <MergeRequestAutoClose projectId={projectId()} />}
                </For>
              ) : (
                <For each={[key]}>
                  {() => <RepositoryNotifications projectId={projectId()} />}
                </For>
              )}
            </div>
          </div>
        );
      })()}
    </>
  );
};
