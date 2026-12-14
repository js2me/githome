import { Magnifier } from '@gravity-ui/icons';
import { type ReactNode, useContext } from 'react';
import { t } from '@/shared/lib/i18n';
import { DiffSearchContext } from '@/shared/ui/git-diff/ui/components/diff-search/diff-search-context';

export function ReviewChangesPane({
  count,
  loading,
  content,
}: {
  count: number | null;
  loading: boolean;
  content: ReactNode;
}) {
  const search = useContext(DiffSearchContext);
  return (
    <section className="mr-overview-changes" aria-labelledby="mr-files-heading">
      <div className="mr-overview-changes-head">
        <h2 id="mr-files-heading">
          {loading || count === null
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
}
