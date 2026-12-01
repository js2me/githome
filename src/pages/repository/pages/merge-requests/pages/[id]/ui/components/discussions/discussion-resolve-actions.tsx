import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { CheckIcon } from './check-icon';

export const DiscussionResolveActions = observer(
  ({
    discussionId,
    resolved,
    isResolving,
    disabled = false,
    onResolve,
  }: {
    discussionId: string;
    resolved: boolean;
    isResolving: boolean;
    disabled?: boolean;
    onResolve: (discussionId: string, resolved: boolean) => void;
  }) => (
    <button
      className="glass-control ms-auto mr-discussion-footer-action inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold text-xs disabled:cursor-wait"
      type="button"
      disabled={isResolving || disabled}
      onClick={() => onResolve(discussionId, !resolved)}
    >
      <CheckIcon />
      {isResolving
        ? resolved
          ? t('review.reopening')
          : t('review.resolving')
        : resolved
          ? t('review.reopenThread')
          : t('review.resolveThread')}
    </button>
  ),
);
