import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { IssueList } from './components/issue-list';
import './issues.css';
export const IssuesPage = function IssuesPage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();
  const connection = derived(() => workspace.stores.settings.activeConnection);
  const projectId = derived(() =>
    Number(workspace.routes.issues.params?.projectId),
  );
  return (
    <>
      {(() => {
        if (!connection.value)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (!Number.isSafeInteger(projectId.value) || projectId.value <= 0)
          return (
            <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>
          );
        return (
          <For each={[`${connection.value.id}/${projectId.value}`]}>
            {() => (
              <IssueList
                scope={{
                  workspace,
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
