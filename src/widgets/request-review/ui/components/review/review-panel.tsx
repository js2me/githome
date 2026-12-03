import {
  Check,
  Clock,
  CodePullRequestCheck,
  PencilToLine,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import './review-panel.css';

const statuses = {
  changes: { label: 'review.changesRequested', Icon: PencilToLine },
  pending: { label: 'review.awaitingApprovals', Icon: Clock },
  success: { label: 'review.approved', Icon: Check },
} as const;

export type ReviewTone = keyof typeof statuses;

export const ReviewPanel = observer(
  ({
    tone,
    summary,
    actions,
    error,
    people,
  }: {
    tone?: ReviewTone;
    summary?: ReactNode;
    actions?: ReactNode;
    error?: string | null;
    people: ReactNode;
  }) => {
    const titleId = useId();
    const status = tone && statuses[tone];
    return (
      <section className="mr-review" data-tone={tone} aria-labelledby={titleId}>
        <div className="mr-review-main">
          <div className="mr-review-heading">
            <span className="mr-review-icon" aria-hidden>
              <CodePullRequestCheck className="size-6" />
            </span>
            <div
              className="mr-review-summary grid min-w-0 gap-2"
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h2
                  id={titleId}
                  className="font-semibold text-lg leading-tight"
                >
                  {t('review.review')}
                </h2>
                {status && (
                  <span className="mr-review-status" data-tone={tone}>
                    <status.Icon className="size-3.5 shrink-0" aria-hidden />
                    {t(status.label)}
                  </span>
                )}
              </div>
              {summary}
            </div>
          </div>
          {actions}
        </div>
        {error && (
          <StatusMessage className="mx-4 mt-0 mb-4" error>
            {error}
          </StatusMessage>
        )}
        {people}
      </section>
    );
  },
);
