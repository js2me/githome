import { observer } from 'mobx-react-lite';
import { useViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { RepositoryPageVM } from '../../../../model/vm';
import { IssueDetail } from './detail/issue-detail';
import '../issues.css';

export const IssuePage = observer(function IssuePage() {
  const { globals: workspace } = useViewModel<RepositoryPageVM>();
  const connection = workspace.stores.settings.activeConnection;
  const projectId = Number(workspace.routes.issue.params?.projectId);
  const issueIid = Number(workspace.routes.issue.params?.issueIid);
  if (!connection)
    return <StatusMessage>{t('common.connectToGitlab')}</StatusMessage>;
  if (![projectId, issueIid].every((id) => Number.isSafeInteger(id) && id > 0))
    return <StatusMessage error>{t('issues.invalidTarget')}</StatusMessage>;
  return (
    <IssueDetail
      key={`${connection.id}/${projectId}/${issueIid}`}
      scope={{ workspace, connection, projectId }}
      iid={issueIid}
    />
  );
});
