import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { isResourceId } from '@/features/workspace-navigation/model/links/project-resource';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../../model/vm';
import { IssueDetail } from './detail/issue-detail';
import '../issues.css';
export function IssuePage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();

  const projectId = () => Number(workspace.routes.issue.params?.projectId);
  const issueIid = () => Number(workspace.routes.issue.params?.issueIid);
  return (
    <Show
      when={workspace.stores.settings.activeConnection}
      keyed
      fallback={<StatusMessage>{t('common.connectToGitlab')}</StatusMessage>}
    >
      {(connection) => (
        <Show
          when={
            isResourceId(projectId()) &&
            isResourceId(issueIid()) &&
            `${projectId()}/${issueIid()}`
          }
          keyed
          fallback={
            <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>
          }
        >
          <IssueDetail
            scope={{
              workspace,
              connection,
              projectId: projectId(),
            }}
            iid={issueIid()}
          />
        </Show>
      )}
    </Show>
  );
}
