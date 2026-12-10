import {
  CircleExclamation,
  Code,
  CodePullRequest,
  File,
  Timeline,
} from '@gravity-ui/icons';
import { getMergeRequestState } from '@/entities/gitlab-merge-requests/model/state';
import { getMergeRequestStateColor } from '@/entities/gitlab-merge-requests/ui/components/mr-state-color';
import {
  isFilesNavItem,
  isIssueNavItem,
  isMergeRequestNavItem,
  isPipelinesNavItem,
  type WorkspaceTab,
} from '@/features/workspace-navigation/model/workspace-tab';
import { cn } from '@/shared/lib/cn';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';

export function WorkspaceTabIcon({
  item,
  agentBusy,
}: {
  item: WorkspaceTab;
  agentBusy?: boolean;
}) {
  if (item.kind === 'page')
    return <File className="size-4 text-brand" aria-hidden />;
  if (agentBusy)
    return <AiAgentIcon className="size-4 shrink-0 text-accent-blue" active />;
  if (isFilesNavItem(item))
    return <Code className="size-4 text-brand" aria-hidden />;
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
