import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
export const IssueError = function IssueError(_props: {
  error: unknown;
  retry?: () => void;
}) {
  return (
    <>
      {(() => {
        if (_props.error == null) return null;
        return (
          <StatusMessage error className="mt-2 break-words">
            {_props.error instanceof Error
              ? _props.error.message
              : t('common.couldNotCompleteTheAction')}
            {_props.retry && (
              <button
                type="button"
                class="glass-control issue-button ml-2"
                onClick={_props.retry}
              >
                {t('common.retry')}
              </button>
            )}
          </StatusMessage>
        );
      })()}
    </>
  );
};
