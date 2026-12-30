import { withViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { Magnifier, Plus, Tag } from '@/shared/lib/solid/icons';
import { LoadMoreSentinel } from '@/shared/ui/load-more-sentinel/ui';
import { Markdown } from '@/shared/ui/markdown/ui';
import { RadioToggle } from '@/shared/ui/radio-toggle/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { VersionDialog } from '../management/ui';
import { VersionsPageVM } from '../model/vm';
import { VersionActions } from './components/version-actions';
import './versions.css';
import { CreateVersionDialog } from './components/create-version-dialog';
import { TagPreviewDialog } from './components/tag-preview-dialog';
import { TagsTable } from './components/tags-table';
import { VersionEntry } from './components/version-entry';

const sections = [
  ['tags', 'versions.tags'],
  ['releases', 'versions.releases'],
] as const;

const control =
  'inline-flex min-h-9 items-center rounded-lg border border-[var(--glass-border)] px-3 py-1.5 font-medium text-sm hover:bg-[var(--glass-hover)] disabled:opacity-50';
export const VersionsPage = withViewModel(VersionsPageVM, ({ model }) => {
  const list = () => model[model.section];
  const query = () => (model.selectedTag ? model.tag : list());
  const tags = createMemo(() =>
    model.selectedTag
      ? model.tag.data
        ? [model.tag.data]
        : []
      : (model.tags.data?.pages.flatMap(({ items }) => items) ?? []),
  );
  const releases = createMemo(
    () => model.releases.data?.pages.flatMap(({ items }) => items) ?? [],
  );
  return (
    <section
      class="versions-page w-full min-w-0"
      aria-labelledby="versions-heading"
    >
      <h2 id="versions-heading" class="sr-only">
        {t('versions.title')}
      </h2>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <RadioToggle
          label={t('versions.title')}
          value={model.section}
          options={sections}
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
        (!model.selectedTag || tags().length > 0) && (
          <TagsTable
            tags={tags()}
            project={model.project}
            onOpenTag={model.openTagPreview}
            commitFilesHref={model.commitFilesHref}
            sort={model.selectedTag ? undefined : model.tagSort}
            onSort={model.toggleTagSort}
          />
        )}
      {query().isLoading && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {query().error && (
        <StatusMessage error className="mb-4 flex flex-wrap items-center gap-3">
          {t('versions.loadError')}
          <button
            class={control}
            type="button"
            disabled={query().isFetching}
            onClick={() =>
              void (!model.selectedTag && list().isFetchNextPageError
                ? list().fetchNextPage()
                : query().refetch())
            }
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {query().data &&
        !query().error &&
        !(model.section === 'tags'
          ? tags().length > 0
          : releases().length > 0) && (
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
      {model.section === 'releases' && releases().length > 0 && (
        <ul
          class="glass-panel m-0 list-none divide-y divide-[var(--glass-border)] rounded-lg p-0"
          aria-label={t('versions.releases')}
        >
          {releases().map((release) => (
            <VersionEntry
              title={release.name || release.tag_name}
              actions={<VersionActions item={release} />}
              href={model.entryHref(release.tag_name)}
              label={
                <button
                  type="button"
                  aria-haspopup="dialog"
                  class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md bg-[var(--glass-selected)] px-2 py-1 text-[var(--glass-accent)] hover:underline"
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
      {!model.selectedTag && list().hasNextPage && !list().error && (
        <LoadMoreSentinel
          disabled={list().isFetching}
          onLoadMore={() => void list().fetchNextPage()}
        />
      )}
      {!model.selectedTag && list().isFetchingNextPage && (
        <p class="py-2 text-center text-fg-muted text-xs" role="status">
          {t('common.loading')}
        </p>
      )}
      {model.previewTag && <TagPreviewDialog name={model.previewTag} />}
      <Show when={model.management} keyed>
        {(context) => (
          <VersionDialog
            context={context}
            onClose={model.closeManagement}
            onRefresh={model.finishManagement}
          />
        )}
      </Show>
      {model.creation && (
        <CreateVersionDialog
          {...model.creation}
          onClose={model.closeCreation}
          onCreated={model.finishCreation}
        />
      )}
    </section>
  );
});
