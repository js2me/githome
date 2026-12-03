import { CodeMerge, CodePullRequest, Pencil, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import {
  getMergeRequestState,
  getMergeRequestStateColor,
  getMergeRequestStateLabel,
  type MergeRequestStateSource,
} from '@/entities/gitlab-merge-requests';
import { cn } from '@/shared/lib/cn';

export const MergeRequestTitle = observer(
  ({
    mergeRequest,
    toolbar,
    branches,
    children,
  }: {
    mergeRequest: MergeRequestStateSource;
    toolbar: ReactNode;
    branches: ReactNode;
    children: ReactNode;
  }) => {
    const state = getMergeRequestState(mergeRequest);
    const Icon =
      state === 'draft'
        ? Pencil
        : state === 'merged'
          ? CodeMerge
          : state === 'closed'
            ? Xmark
            : CodePullRequest;

    return (
      <div
        data-mr-state={state}
        className={cn(
          '-ms-[calc(var(--mr-stripe-gap)+3px)] flex min-w-0 flex-col gap-3 border-current border-s-[3px] ps-(--mr-stripe-gap) [--mr-stripe-gap:min(12px,calc(var(--mr-overview-padding,15px)-3px))]',
          getMergeRequestStateColor(state),
        )}
      >
        {toolbar}
        <div className="flex min-w-0 flex-col gap-1.5">
          <span
            className="flex items-center gap-1.5 font-semibold text-xs"
            data-mr-status-label
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {getMergeRequestStateLabel(state)}
          </span>
          <h1 className="m-0 font-semibold @lg:text-[26px] text-fg-default text-xl leading-tight tracking-tight [overflow-wrap:anywhere]">
            {children}
          </h1>
        </div>
        {branches}
      </div>
    );
  },
);
