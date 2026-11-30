import type { GitLabMergeRequestDC } from '@/shared/api/gitlab';
import { type MessageKey, t } from '@/shared/lib/i18n';

export type MergeRequestStateSource = Pick<
  GitLabMergeRequestDC,
  'state' | 'draft' | 'work_in_progress'
>;

const stateLabels: Record<string, MessageKey> = {
  draft: 'review.draft',
  opened: 'review.open',
  merged: 'review.merged',
  closed: 'review.closed',
  locked: 'review.locked',
  reopened: 'review.reopened',
};

export function getMergeRequestState(request: MergeRequestStateSource) {
  return request.state === 'opened' &&
    (request.draft ?? request.work_in_progress)
    ? 'draft'
    : request.state;
}

export function getMergeRequestStateLabel(state: string) {
  return Object.hasOwn(stateLabels, state) ? t(stateLabels[state]) : state;
}
