import {
  Clock,
  CodeMerge,
  CodePullRequest,
  Pencil,
  Xmark,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import {
  getMergeRequestState,
  getMergeRequestStateLabel,
  type MergeRequestStateSource,
} from '@/entities/gitlab-merge-requests/model/state';
import { getMergeRequestStateColor } from '@/entities/gitlab-merge-requests/ui/components/mr-state-color';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';

export const MergeRequestTitle = observer(
  ({
    mergeRequest,
    isMerging,
    beforeTitle,
    branches,
    afterBranches,
    children,
  }: {
    mergeRequest: MergeRequestStateSource;
    isMerging?: boolean;
    beforeTitle?: ReactNode;
    branches: ReactNode;
    afterBranches?: ReactNode;
    children: ReactNode;
  }) => {
    const state = isMerging ? 'merging' : getMergeRequestState(mergeRequest);
    const Icon =
      state === 'draft'
        ? Pencil
        : state === 'merged'
          ? CodeMerge
          : state === 'closed'
            ? Xmark
            : state === 'merging'
              ? Clock
              : CodePullRequest;

    return (
      <div
        data-mr-state={state}
        className={cn(
          '-ms-[var(--mr-overview-padding,0px)] flex min-w-0 flex-col gap-3 border-s-4 border-s-current border-t border-t-border-default bg-[radial-gradient(ellipse_80%_100%_at_top_left,color-mix(in_oklab,currentColor_8%,transparent),transparent)] @md:py-4 py-3 ps-[max(0px,calc(var(--mr-overview-padding,0px)-4px))] @md:pe-4 pe-3',
          state === 'opened' || state === 'merging'
            ? 'text-fg-link'
            : getMergeRequestStateColor(state),
        )}
      >
        {beforeTitle}
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-2">
          <h1 className="m-0 min-w-0 font-semibold @lg:text-[26px] text-fg-default text-xl leading-tight tracking-tight [overflow-wrap:anywhere]">
            {children}
          </h1>
          <span
            className="inline-flex max-w-full items-center gap-1.5 self-center rounded-full bg-current/10 px-2 py-1 font-semibold text-xs"
            data-mr-status-label
          >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {isMerging ? t('review.merging') : getMergeRequestStateLabel(state)}
          </span>
        </div>
        {branches}
        {afterBranches}
      </div>
    );
  },
);
