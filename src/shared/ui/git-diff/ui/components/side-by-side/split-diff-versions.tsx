import { ChevronLeft, ChevronRight } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { FileDiffComparison } from '../../../model/side-by-side/comparison';

const arrowClass =
  'glass-control grid size-8 shrink-0 place-items-center rounded-md enabled:cursor-pointer disabled:opacity-40';

export const SplitDiffVersions = observer(
  ({ model }: { model: FileDiffComparison }) => {
    if (!model.hasVersions) return null;

    const previousLabel = t('diff.previousVersion');
    const nextLabel = t('diff.nextVersion');

    return (
      <div className="order-last flex w-full items-center justify-center gap-2 sm:order-none sm:w-auto">
        <button
          type="button"
          className={arrowClass}
          aria-label={previousLabel}
          title={previousLabel}
          disabled={!model.previousVersion}
          onClick={model.previous}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <output className="min-w-0 px-1 text-center font-medium text-xs">
          {model.version?.label}
        </output>
        <button
          type="button"
          className={arrowClass}
          aria-label={nextLabel}
          title={nextLabel}
          disabled={!model.nextVersion}
          onClick={model.next}
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    );
  },
);
