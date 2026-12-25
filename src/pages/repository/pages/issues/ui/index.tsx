import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { isResourceId } from '@/features/workspace-navigation/model/links/project-resource';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { IssueList } from './components/issue-list';
import './issues.css';
export function IssuesPage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();

  const projectId = () => Number(workspace.routes.issues.params?.projectId);
  return (
    <Show
      when={workspace.stores.settings.activeConnection}
      keyed
      fallback={<StatusMessage>{t('common.connectToGitlab')}</StatusMessage>}
    >
      {(connection) => (
        <Show
          when={isResourceId(projectId()) && projectId()}
          keyed
          fallback={
            <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>
          }
        >
          {(id) => (
            <IssueList
              scope={{
                workspace,
                connection,
                projectId: id,
              }}
            />
          )}
        </Show>
      )}
    </Show>
  );
}
