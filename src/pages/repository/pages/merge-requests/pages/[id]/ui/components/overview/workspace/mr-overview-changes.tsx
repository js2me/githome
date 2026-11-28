import { Magnifier } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useContext } from 'react';
import { t } from '@/shared/lib/i18n';
import { DiffSearchContext } from '@/shared/ui/git-diff/components/diff-search/diff-search-context';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';

export const MrOverviewChanges = observer(
  ({ model, content }: { model: MergeRequestDetailVM; content: ReactNode }) => {
    const search = useContext(DiffSearchContext);
    const detail = model.parentViewModel.mrInfo.detailView;
    if (!detail) return null;
    const { commits } = model;
    const count = commits.selectedId
      ? commits.changes.length
      : detail.changes.length;
    const loading = commits.selectedId
      ? commits.query.isLoading || commits.diffQuery.isLoading
      : detail.isPreparingDiffs;

    return (
      <section
        className="mr-overview-changes"
        aria-labelledby="mr-files-heading"
      >
        <div className="mr-overview-changes-head">
          <h2 id="mr-files-heading">
            {loading
              ? t('review.changes')
              : t('workbench.filesChanged', { count })}
          </h2>
          <button
            className="glass-control inline-flex min-h-8 items-center gap-2 rounded-md px-2.5 text-xs"
            type="button"
            aria-label={t('workbench.searchCode')}
            title={t('workbench.searchCode')}
            onClick={() => search?.open()}
          >
            <Magnifier className="size-4 shrink-0" aria-hidden />
          </button>
        </div>
        {content}
      </section>
    );
  },
);
