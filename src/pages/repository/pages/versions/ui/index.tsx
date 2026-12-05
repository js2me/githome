import { Link } from 'mobx-route/react';
import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { Markdown } from '@/shared/ui/markdown/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { VersionsPageVM } from '../model/vm';
import { VersionEntry } from './components/version-entry';

const control =
  'inline-flex min-h-9 items-center rounded-lg border border-[var(--glass-border)] px-3 py-1.5 font-medium text-sm hover:bg-[var(--glass-hover)] aria-[current=page]:bg-[var(--glass-selected)] aria-[current=page]:text-[var(--glass-accent)] disabled:opacity-50';

export const VersionsPage = withViewModel(VersionsPageVM, ({ model }) => {
  const { section } = model;
  const query = model[section];
  const hasEntries = query.data?.pages.some(({ items }) => items.length > 0);

  return (
    <section className="w-full min-w-0" aria-labelledby="versions-heading">
      <h2 id="versions-heading" className="sr-only">
        {t('versions.title')}
      </h2>
      <nav
        className="mb-4 flex flex-wrap gap-2"
        aria-label={t('versions.title')}
      >
        {(['tags', 'releases'] as const).map((tab) => (
          <Link
            key={tab}
            className={control}
            aria-current={section === tab ? 'page' : undefined}
            href={model.sectionHref(tab)}
          >
            {t(`versions.${tab}`)}
          </Link>
        ))}
      </nav>
      {query.isLoading && <StatusMessage>{t('common.loading')}</StatusMessage>}
      {query.error && (
        <StatusMessage error className="mb-4 flex flex-wrap items-center gap-3">
          {t('versions.loadError')}
          <button
            className={control}
            type="button"
            disabled={query.isFetching}
            onClick={() =>
              void (query.isFetchNextPageError
                ? query.fetchNextPage()
                : query.refetch())
            }
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {query.data && !query.error && !hasEntries && (
        <StatusMessage>
          {t(section === 'tags' ? 'versions.noTags' : 'versions.noReleases')}
        </StatusMessage>
      )}
      {hasEntries && (
        <ul
          className="glass-panel m-0 list-none divide-y divide-[var(--glass-border)] rounded-lg p-0"
          aria-label={t(`versions.${section}`)}
        >
          {section === 'tags'
            ? model.tags.data?.pages.flatMap(({ items }) =>
                items.map((tag) => (
                  <VersionEntry
                    key={tag.name}
                    title={tag.name}
                    href={model.entryHref(tag.name)}
                    label={tag.commit.short_id}
                    date={tag.created_at}
                    protectedLabel={
                      tag.protected ? t('versions.protectedTag') : undefined
                    }
                  >
                    {tag.message && (
                      <p className="wrap-anywhere mt-2 whitespace-pre-wrap text-sm">
                        {tag.message}
                      </p>
                    )}
                  </VersionEntry>
                )),
              )
            : model.releases.data?.pages.flatMap(({ items }) =>
                items.map((release) => (
                  <VersionEntry
                    key={release.tag_name}
                    title={release.name || release.tag_name}
                    href={model.entryHref(release.tag_name)}
                    label={
                      release.name !== release.tag_name && release.name
                        ? release.tag_name
                        : undefined
                    }
                    date={release.released_at}
                  >
                    {release.description && (
                      <Markdown
                        className="mt-2 text-sm"
                        text={release.description}
                      />
                    )}
                  </VersionEntry>
                )),
              )}
        </ul>
      )}
      {query.hasNextPage && !query.isFetchNextPageError && (
        <button
          className={`${control} mt-4`}
          type="button"
          disabled={query.isFetching}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage
            ? t('common.loading')
            : t('versions.loadMore')}
        </button>
      )}
    </section>
  );
});
