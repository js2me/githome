import { withViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Magnifier, Plus, Tag } from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { Markdown } from '@/shared/ui/markdown/ui';
import { RadioToggle } from '@/shared/ui/radio-toggle/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { VersionsPageVM } from '../model/vm';
import { CreateVersionDialog } from './components/create-version-dialog';
import { TagPreviewDialog } from './components/tag-preview-dialog';
import { TagsTable } from './components/tags-table';
import { VersionEntry } from './components/version-entry';

const control =
  'inline-flex min-h-9 items-center rounded-lg border border-[var(--glass-border)] px-3 py-1.5 font-medium text-sm hover:bg-[var(--glass-hover)] disabled:opacity-50';
export const VersionsPage = withViewModel(VersionsPageVM, ({ model }) => {
  const creation = derived(() => model.creation);
  const list = derived(() => model[model.section]);
  const query = derived(() => (model.selectedTag ? model.tag : list.value));
  const tags = derived(() =>
    model.selectedTag
      ? model.tag.data
        ? [model.tag.data]
        : []
      : (model.tags.data?.pages.flatMap(({ items }) => items) ?? []),
  );
  const releases = derived(
    () => model.releases.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  const hasEntries = derived(() =>
    model.section === 'tags'
      ? tags.value.length > 0
      : releases.value.length > 0,
  );
  return (
    <section class="w-full min-w-0" aria-labelledby="versions-heading">
      <h2 id="versions-heading" class="sr-only">
        {t('versions.title')}
      </h2>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <RadioToggle
          label={t('versions.title')}
          value={model.section}
          options={[
            {
              value: 'tags',
              label: t('versions.tags'),
            },
            {
              value: 'releases',
              label: t('versions.releases'),
            },
          ]}
          onChange={model.openSection}
        />
        {model.canCreate && (
          <button
            type="button"
            class={`${control} gap-1.5 font-semibold`}
            onClick={model.openCreation}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t(
              model.section === 'tags'
                ? 'versions.newTag'
                : 'versions.newRelease',
            )}
          </button>
        )}
      </div>
      {model.section === 'tags' && !model.selectedTag && (
        <div class="relative mb-3 w-full max-w-xs">
          <Magnifier
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            class="glass-input min-h-9 w-full rounded-lg ps-9 pe-3 text-sm"
            aria-label={t('versions.searchTags')}
            placeholder={t('versions.searchTags')}
            value={model.tagSearchValue}
            onInput={(event) => model.setTagSearch(event.currentTarget.value)}
          />
        </div>
      )}
      {model.selectedTag && (
        <Link href={model.sectionHref('tags')} className={`${control} mb-4`}>
          {t('versions.allTags')}
        </Link>
      )}
      {model.section === 'tags' &&
        (!model.selectedTag || tags.value.length > 0) && (
          <TagsTable
            tags={tags.value}
            project={model.project}
            onOpenTag={model.openTagPreview}
            commitFilesHref={model.commitFilesHref}
            sort={model.selectedTag ? undefined : model.tagSort}
            onSort={model.toggleTagSort}
          />
        )}
      {query.value.isLoading && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {query.value.error && (
        <StatusMessage error className="mb-4 flex flex-wrap items-center gap-3">
          {t('versions.loadError')}
          <button
            class={control}
            type="button"
            disabled={query.value.isFetching}
            onClick={() =>
              void (!model.selectedTag && list.value.isFetchNextPageError
                ? list.value.fetchNextPage()
                : query.value.refetch())
            }
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {query.value.data && !query.value.error && !hasEntries.value && (
        <StatusMessage>
          {t(
            model.section === 'releases'
              ? 'versions.noReleases'
              : model.tagSearch
                ? 'versions.noTagsMatch'
                : 'versions.noTags',
          )}
        </StatusMessage>
      )}
      {model.section === 'releases' && releases.value.length > 0 && (
        <ul
          class="glass-panel m-0 list-none divide-y divide-[var(--glass-border)] rounded-lg p-0"
          aria-label={t('versions.releases')}
        >
          {releases.value.map((release) => (
            <VersionEntry
              title={release.name || release.tag_name}
              href={model.entryHref(release.tag_name)}
              label={
                <button
                  type="button"
                  aria-haspopup="dialog"
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--glass-selected)] px-2 py-1 text-[var(--glass-accent)] hover:underline"
                  onClick={() => model.openTagPreview(release.tag_name)}
                >
                  <Tag className="size-3.5 shrink-0" aria-hidden="true" />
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
      {!model.selectedTag && list.value.hasNextPage && !list.value.error && (
        <LoadMoreSentinel
          disabled={list.value.isFetching}
          onLoadMore={() => void list.value.fetchNextPage()}
        />
      )}
      {!model.selectedTag && list.value.isFetchingNextPage && (
        <p class="py-2 text-center text-fg-muted text-xs" role="status">
          {t('common.loading')}
        </p>
      )}
      {model.previewTag && (
        <TagPreviewDialog model={model} name={model.previewTag} />
      )}
      {creation.value && (
        <CreateVersionDialog
          {...creation.value}
          onClose={model.closeCreation}
          onCreated={model.finishCreation}
        />
      )}
    </section>
  );
});
