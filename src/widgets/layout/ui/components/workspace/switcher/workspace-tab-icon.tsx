import {
  CircleExclamation,
  CodePullRequest,
  Timeline,
} from '@gravity-ui/icons';
import {
  getMergeRequestState,
  getMergeRequestStateColor,
} from '@/entities/gitlab-merge-requests';
import {
  isIssueNavItem,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  type WorkspaceTab,
} from '@/features/workspace-navigation';
import { cn } from '@/shared/lib/cn';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';

export function WorkspaceTabIcon({
  item,
  agentBusy,
}: {
  item: WorkspaceTab;
  agentBusy?: boolean;
}) {
  if (agentBusy)
    return <AiAgentIcon className="size-4 shrink-0 text-accent-blue" active />;
  if (isPipelinesNavItem(item))
    return <Timeline className="size-4 text-brand" aria-hidden />;
  if (isIssueNavItem(item))
    return <CircleExclamation className="size-4 text-brand" aria-hidden />;
  const status = isMergeRequestNavItem(item) ? item.payload.status : undefined;
  return (
    <CodePullRequest
      className={cn(
        'size-4',
        status
          ? getMergeRequestStateColor(getMergeRequestState(status))
          : 'text-brand',
      )}
      aria-hidden
    />
  );
}
