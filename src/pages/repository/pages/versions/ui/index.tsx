import { Magnifier, Plus, Tag } from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { Markdown } from '@/shared/ui/markdown/ui';
import { RadioToggle } from '@/shared/ui/radio-toggle/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { VersionsPageVM } from '../model/vm';
import { CreateVersionDialog } from './components/create-version-dialog';
import { TagPreviewDialog } from './components/tag-preview-dialog';
import { TagsTable } from './components/tags-table';
import { VersionEntry } from './components/version-entry';

const control =
  'inline-flex min-h-9 items-center rounded-lg border border-[var(--glass-border)] px-3 py-1.5 font-medium text-sm hover:bg-[var(--glass-hover)] disabled:opacity-50';

export const VersionsPage = withViewModel(VersionsPageVM, ({ model }) => {
  const { section, selectedTag } = model;
  const creation = model.creation;
  const list = model[section];
  const query = selectedTag ? model.tag : list;
  const tags = selectedTag
    ? model.tag.data
      ? [model.tag.data]
      : []
    : (model.tags.data?.pages.flatMap(({ items }) => items) ?? []);
  const releases =
    model.releases.data?.pages.flatMap(({ items }) => items) ?? [];
  const hasEntries = section === 'tags' ? tags.length > 0 : releases.length > 0;

  return (
    <section className="w-full min-w-0" aria-labelledby="versions-heading">
      <h2 id="versions-heading" className="sr-only">
        {t('versions.title')}
      </h2>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <RadioToggle
          label={t('versions.title')}
          value={section}
          options={[
            { value: 'tags', label: t('versions.tags') },
            { value: 'releases', label: t('versions.releases') },
          ]}
          onChange={model.openSection}
        />
        {model.canCreate && (
          <button
            type="button"
            className={`${control} gap-1.5 font-semibold`}
            onClick={model.openCreation}
          >
            <Plus className="size-4" aria-hidden />
            {t(section === 'tags' ? 'versions.newTag' : 'versions.newRelease')}
          </button>
        )}
      </div>
      {section === 'tags' && !selectedTag && (
        <div className="relative mb-3 w-full max-w-xs">
          <Magnifier
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            aria-hidden
          />
          <input
            type="search"
            className="glass-input min-h-9 w-full rounded-lg ps-9 pe-3 text-sm"
            aria-label={t('versions.searchTags')}
            placeholder={t('versions.searchTags')}
            value={model.tagSearchValue}
            onChange={(event) => model.setTagSearch(event.currentTarget.value)}
          />
        </div>
      )}
      {selectedTag && (
        <Link href={model.sectionHref('tags')} className={`${control} mb-4`}>
          {t('versions.allTags')}
        </Link>
      )}
      {section === 'tags' && (!selectedTag || tags.length > 0) && (
        <TagsTable
          tags={tags}
          project={model.project}
          onOpenTag={model.openTagPreview}
          commitFilesHref={model.commitFilesHref}
          sort={selectedTag ? undefined : model.tagSort}
          onSort={model.toggleTagSort}
        />
      )}
      {query.isLoading && <StatusMessage>{t('common.loading')}</StatusMessage>}
      {query.error && (
        <StatusMessage error className="mb-4 flex flex-wrap items-center gap-3">
          {t('versions.loadError')}
          <button
            className={control}
            type="button"
            disabled={query.isFetching}
            onClick={() =>
              void (!selectedTag && list.isFetchNextPageError
                ? list.fetchNextPage()
                : query.refetch())
            }
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {query.data && !query.error && !hasEntries && (
        <StatusMessage>
          {t(
            section === 'releases'
              ? 'versions.noReleases'
              : model.tagSearch
                ? 'versions.noTagsMatch'
                : 'versions.noTags',
          )}
        </StatusMessage>
      )}
      {section === 'releases' && releases.length > 0 && (
        <ul
          className="glass-panel m-0 list-none divide-y divide-[var(--glass-border)] rounded-lg p-0"
          aria-label={t('versions.releases')}
        >
          {releases.map((release) => (
            <VersionEntry
              key={release.tag_name}
              title={release.name || release.tag_name}
              href={model.entryHref(release.tag_name)}
              label={
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--glass-selected)] px-2 py-1 text-[var(--glass-accent)] hover:underline"
                  onClick={() => model.openTagPreview(release.tag_name)}
                >
                  <Tag className="size-3.5 shrink-0" aria-hidden />
                  {release.tag_name}
                </button>
              }
              date={release.released_at}
            >
              {release.description && (
                <Markdown className="mt-2 text-sm" text={release.description} />
              )}
            </VersionEntry>
          ))}
        </ul>
      )}
      {!selectedTag && list.hasNextPage && !list.error && (
        <LoadMoreSentinel
          disabled={list.isFetching}
          onLoadMore={() => void list.fetchNextPage()}
        />
      )}
      {!selectedTag && list.isFetchingNextPage && (
        <p className="py-2 text-center text-fg-muted text-xs" role="status">
          {t('common.loading')}
        </p>
      )}
      {model.previewTag && (
        <TagPreviewDialog model={model} name={model.previewTag} />
      )}
      {creation && (
        <CreateVersionDialog
          {...creation}
          onClose={model.closeCreation}
          onCreated={model.finishCreation}
        />
      )}
    </section>
  );
});
