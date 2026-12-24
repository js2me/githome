import { createUniqueId, type JSX, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  Check,
  Clock,
  CodePullRequestCheck,
  PencilToLine,
} from '@/shared/lib/solid/icons';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import './review-panel.css';

const statuses = {
  changes: {
    label: 'review.changesRequested',
    Icon: PencilToLine,
  },
  pending: {
    label: 'review.awaitingApprovals',
    Icon: Clock,
  },
  success: {
    label: 'review.approved',
    Icon: Check,
  },
} as const;
export type ReviewTone = keyof typeof statuses;
export const ReviewPanel = (_props: {
  tone?: ReviewTone;
  summary?: JSX.Element;
  actions?: JSX.Element;
  error?: string | null;
  people: JSX.Element;
}) => {
  const titleId = createUniqueId();
  const status = () => _props.tone && statuses[_props.tone];
  return (
    <section
      class="mr-review"
      data-tone={_props.tone}
      aria-labelledby={titleId}
    >
      <div class="mr-review-main">
        <div class="mr-review-heading">
          <span class="mr-review-icon" aria-hidden="true">
            <CodePullRequestCheck className="size-6" />
          </span>
          <div class="mr-review-summary grid min-w-0 gap-2" aria-live="polite">
            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h2 id={titleId} class="font-semibold text-lg leading-tight">
                {t('review.review')}
              </h2>
              <Show when={status()} keyed>
                {(current) => (
                  <span class="mr-review-status" data-tone={_props.tone}>
                    <current.Icon
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    {t(current.label)}
                  </span>
                )}
              </Show>
            </div>
            {_props.summary}
          </div>
        </div>
        {_props.actions}
      </div>
      {_props.error && (
        <StatusMessage className="mx-4 mt-0 mb-4" error>
          {_props.error}
        </StatusMessage>
      )}
      {_props.people}
    </section>
  );
};
