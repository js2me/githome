import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../../model/vm';
import { IssueDetail } from './detail/issue-detail';
import '../issues.css';
export const IssuePage = function IssuePage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();
  const connection = derived(() => workspace.stores.settings.activeConnection);
  const projectId = derived(() =>
    Number(workspace.routes.issue.params?.projectId),
  );
  const issueIid = derived(() =>
    Number(workspace.routes.issue.params?.issueIid),
  );
  return (
    <>
      {(() => {
        if (!connection.value)
          return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
        if (
          ![projectId.value, issueIid.value].every(
            (id) => Number.isSafeInteger(id) && id > 0,
          )
        )
          return (
            <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>
          );
        return (
          <For
            each={[
              `${connection.value.id}/${projectId.value}/${issueIid.value}`,
            ]}
          >
            {() => (
              <IssueDetail
                scope={{
                  workspace,
                  connection: connection.value!,
                  projectId: projectId.value,
                }}
                iid={issueIid.value}
              />
            )}
          </For>
        );
      })()}
    </>
  );
};
