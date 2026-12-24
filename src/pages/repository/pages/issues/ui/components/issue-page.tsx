import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../../model/vm';
import { IssueDetail } from './detail/issue-detail';
import '../issues.css';
export const IssuePage = function IssuePage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();

  const projectId = createMemo(() =>
    Number(workspace.routes.issue.params?.projectId),
  );
  const issueIid = createMemo(() =>
    Number(workspace.routes.issue.params?.issueIid),
  );
  return (
    <>
      {(() => {
        if (!workspace.stores.settings.activeConnection)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (
          ![projectId(), issueIid()].every(
            (id) => Number.isSafeInteger(id) && id > 0,
          )
        )
          return (
            <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>
          );
        return (
          <For
            each={[
              `${workspace.stores.settings.activeConnection.id}/${projectId()}/${issueIid()}`,
            ]}
          >
            {() => (
              <IssueDetail
                scope={{
                  workspace,
                  connection: workspace.stores.settings.activeConnection!,
                  projectId: projectId(),
                }}
                iid={issueIid()}
              />
            )}
          </For>
        );
      })()}
    </>
  );
};
