import { type JSX, useContext } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Magnifier } from '@/shared/lib/solid/icons';
import { DiffSearchContext } from '@/shared/ui/git-diff/ui/components/diff-search/diff-search-context';
export function ReviewChangesPane(props: {
  actions?: JSX.Element;
  count: number | null;
  loading: boolean;
  content: JSX.Element;
}) {
  const search = useContext(DiffSearchContext);
  return (
    <section class="mr-overview-changes" aria-labelledby="mr-files-heading">
      <div class="mr-overview-changes-head">
        <h2 id="mr-files-heading">
          {props.loading || props.count === null
            ? t('review.changes')
            : t('workbench.filesChanged', {
                count: props.count,
              })}
        </h2>
        <button
          class="glass-control inline-flex min-h-8 items-center gap-2 rounded-md px-2.5 text-xs"
          type="button"
          aria-label={t('workbench.searchCode')}
          title={t('workbench.searchCode')}
          onClick={() => search?.open()}
        >
          <Magnifier className="size-4 shrink-0" aria-hidden="true" />
        </button>
        {props.actions}
      </div>
      {props.content}
    </section>
  );
}
