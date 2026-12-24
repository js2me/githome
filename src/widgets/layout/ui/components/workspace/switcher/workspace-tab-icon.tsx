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
export function WorkspaceTabIcon(_props: {
  item: WorkspaceTab;
  agentBusy?: boolean;
}) {
  return (
    <>
      {(() => {
        if (_props.item.kind === 'page')
          return <File className="size-4 text-brand" aria-hidden="true" />;
        if (_props.agentBusy)
          return (
            <AiAgentIcon className="size-4 shrink-0 text-accent-blue" active />
          );
        if (isFilesNavItem(_props.item))
          return <Code className="size-4 text-brand" aria-hidden="true" />;
        if (isPipelinesNavItem(_props.item))
          return <Timeline className="size-4 text-brand" aria-hidden="true" />;
        if (isIssueNavItem(_props.item))
          return (
            <CircleExclamation
              className="size-4 text-brand"
              aria-hidden="true"
            />
          );
        const status = isMergeRequestNavItem(_props.item)
          ? _props.item.payload.status
          : undefined;
        return (
          <CodePullRequest
            className={cn(
              'size-4',
              status
                ? getMergeRequestStateColor(getMergeRequestState(status))
                : 'text-brand',
            )}
            aria-hidden="true"
          />
        );
      })()}
    </>
  );
}
