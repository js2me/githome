import { observer } from 'mobx-react-lite';
import { useViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../model/vm';
import { IssueList } from './components/issue-list';
import './issues.css';

export const IssuesPage = observer(function IssuesPage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();
  const connection = workspace.stores.settings.activeConnection;
  const projectId = Number(workspace.routes.issues.params?.projectId);
  if (!connection)
    return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
  if (!Number.isSafeInteger(projectId) || projectId <= 0)
    return <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>;
  return (
    <IssueList
      key={`${connection.id}/${projectId}`}
      scope={{ workspace, connection, projectId }}
    />
  );
});
