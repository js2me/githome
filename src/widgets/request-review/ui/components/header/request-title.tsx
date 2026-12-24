import type { JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import {
  getMergeRequestState,
  getMergeRequestStateLabel,
  type MergeRequestStateSource,
} from '@/entities/gitlab-merge-requests/model/state';
import { getMergeRequestStateColor } from '@/entities/gitlab-merge-requests/ui/components/mr-state-color';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import {
  Clock,
  CodeMerge,
  CodePullRequest,
  Pencil,
  Xmark,
} from '@/shared/lib/solid/icons';
export const MergeRequestTitle = (_props: {
  mergeRequest: MergeRequestStateSource;
  isMerging?: boolean;
  beforeTitle?: JSX.Element;
  branches: JSX.Element;
  afterBranches?: JSX.Element;
  children: JSX.Element;
}) => {
  const state = derived(() =>
    _props.isMerging ? 'merging' : getMergeRequestState(_props.mergeRequest),
  );
  const getIcon = () =>
    state.value === 'draft'
      ? Pencil
      : state.value === 'merged'
        ? CodeMerge
        : state.value === 'closed'
          ? Xmark
          : state.value === 'merging'
            ? Clock
            : CodePullRequest;
  return (
    <div
      data-mr-state={state.value}
      class={cn(
        '-ms-[var(--mr-overview-padding,0px)] flex min-w-0 flex-col gap-3 border-s-4 border-s-current border-t border-t-border-default bg-[radial-gradient(ellipse_80%_100%_at_top_left,color-mix(in_oklab,currentColor_8%,transparent),transparent)] @md:py-4 py-3 ps-[max(0px,calc(var(--mr-overview-padding,0px)-4px))] @md:pe-4 pe-3',
        state.value === 'opened' || state.value === 'merging'
          ? 'text-fg-link'
          : getMergeRequestStateColor(state.value),
      )}
    >
      {_props.beforeTitle}
      <div class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-2">
        <h1 class="m-0 min-w-0 font-semibold @lg:text-[26px] text-fg-default text-xl leading-tight tracking-tight [overflow-wrap:anywhere]">
          {_props.children}
        </h1>
        <span
          class="inline-flex max-w-full items-center gap-1.5 self-center rounded-full bg-current/10 px-2 py-1 font-semibold text-xs"
          data-mr-status-label
        >
          <Dynamic
            component={getIcon()}
            className="size-3.5 shrink-0"
            aria-hidden="true"
          />
          {_props.isMerging
            ? t('review.merging')
            : getMergeRequestStateLabel(state.value)}
        </span>
      </div>
      {_props.branches}
      {_props.afterBranches}
    </div>
  );
};
