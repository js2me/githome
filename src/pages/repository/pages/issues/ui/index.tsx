import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { IssueList } from './components/issue-list';
import './issues.css';
export const IssuesPage = function IssuesPage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();

  const projectId = createMemo(() =>
    Number(workspace.routes.issues.params?.projectId),
  );
  return (
    <>
      {(() => {
        if (!workspace.stores.settings.activeConnection)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (!Number.isSafeInteger(projectId()) || projectId() <= 0)
          return (
            <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>
          );
        return (
          <For
            each={[
              `${workspace.stores.settings.activeConnection.id}/${projectId()}`,
            ]}
          >
            {() => (
              <IssueList
                scope={{
                  workspace,
                  connection: workspace.stores.settings.activeConnection!,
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
