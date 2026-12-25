import { Dynamic } from 'solid-js/web';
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
import {
  CircleExclamation,
  Code,
  CodePullRequest,
  File,
  Timeline,
} from '@/shared/lib/solid/icons';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
export function WorkspaceTabIcon(props: {
  item: WorkspaceTab;
  agentBusy?: boolean;
}) {
  return (
    <>
      {props.item.kind !== 'page' && props.agentBusy ? (
        <AiAgentIcon className="size-4 shrink-0 text-accent-blue" active />
      ) : (
        <Dynamic
          component={tabIcon(props.item)}
          className={cn('size-4', tabColor(props.item))}
          aria-hidden="true"
        />
      )}
    </>
  );
}

function tabIcon(item: WorkspaceTab) {
  if (item.kind === 'page') return File;
  if (isFilesNavItem(item)) return Code;
  if (isPipelinesNavItem(item)) return Timeline;
  if (isIssueNavItem(item)) return CircleExclamation;
  return CodePullRequest;
}
function tabColor(item: WorkspaceTab) {
  const status = isMergeRequestNavItem(item) && item.payload.status;
  return status
    ? getMergeRequestStateColor(getMergeRequestState(status))
    : 'text-brand';
}
