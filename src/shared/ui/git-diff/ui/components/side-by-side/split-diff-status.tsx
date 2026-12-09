import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { FileDiffComparison } from '../../../model/side-by-side/comparison';

export const SplitDiffStatus = observer(
  ({ model }: { model: FileDiffComparison }) => {
    const { loading, error, tooLarge, retry } = model;

    return (
      <div
        className="flex items-center gap-3 p-4 text-fg-muted text-sm"
        role="status"
      >
        {loading
          ? t('diff.loadingDiff')
          : error
            ? t('diff.couldNotLoadDiff', { v1: error })
            : tooLarge
              ? t('diff.thisDiffIsTooLargeToDisplay')
              : t('diff.noDiffForThisFile')}
        {error && !loading && (
          <button
            type="button"
            className="glass-control cursor-pointer rounded-md px-2 py-1"
            onClick={retry}
          >
            {t('common.retry')}
          </button>
        )}
      </div>
    );
  },
);
