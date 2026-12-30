import { Dynamic } from 'solid-js/web';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import type { RepositoryTag } from '@/shared/api/gitlab/endpoints/versions/contracts';
import { getLocale, t } from '@/shared/lib/i18n';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpArrowDown,
  Lock,
} from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import type { TagOrder, TagSort } from '../../model/version';
import { TagPipeline } from './tag-pipeline';
import { VersionActions } from './version-actions';

type TagsTableProps = {
  tags: readonly RepositoryTag[];
  project: GitLabProjectDC | null;
  onOpenTag: (tag: string) => void;
  commitFilesHref: (commit: RepositoryTag['commit']) => string | undefined;
  sort?: TagSort;
  onSort: (order: TagOrder) => void;
};
const cell = 'px-3 py-1.5';
const heading = `${cell} text-start font-medium`;
const sortButton =
  'inline-flex items-center gap-1 whitespace-nowrap hover:text-fg-default hover:underline';
const sortAria = (sort: TagSort | undefined, order: TagOrder) =>
  sort?.order === order
    ? sort.direction === 'asc'
      ? 'ascending'
      : 'descending'
    : undefined;
const sortIcon = (sort: TagSort, order: TagOrder) =>
  sort.order === order
    ? sort.direction === 'asc'
      ? ArrowUp
      : ArrowDown
    : ArrowUpArrowDown;
export const TagsTable = (props: TagsTableProps) => {
  const getNameIcon = () =>
    props.sort ? sortIcon(props.sort, 'name') : undefined;
  const getDateIcon = () =>
    props.sort ? sortIcon(props.sort, 'updated') : undefined;
  return (
    <div class="glass-panel overflow-x-auto rounded-lg">
      <table
        aria-label={t('versions.tags')}
        class="versions-table w-full min-w-[41rem] border-collapse text-start text-sm"
      >
        <thead class="bg-[var(--glass-hover)] text-fg-muted text-xs">
          <tr>
            <th
              class={`${heading} w-1/4`}
              scope="col"
              aria-sort={sortAria(props.sort, 'name')}
            >
              {getNameIcon() ? (
                <button
                  type="button"
                  class={sortButton}
                  onClick={() => props.onSort('name')}
                >
                  {t('versions.tag')}
                  <Dynamic
                    component={getNameIcon()}
                    className="size-3"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                t('versions.tag')
              )}
            </th>
            <th class={`${cell} w-28 text-start font-medium`} scope="col">
              {t('common.commit')}
            </th>
            <th class={`${heading} w-32`} scope="col">
              {t('pipelines.pipeline2')}
            </th>
            <th
              class={`${heading} w-36`}
              scope="col"
              aria-sort={sortAria(props.sort, 'updated')}
            >
              {getDateIcon() ? (
                <button
                  type="button"
                  class={sortButton}
                  onClick={() => props.onSort('updated')}
                >
                  {t('versions.createdOn')}
                  <Dynamic
                    component={getDateIcon()}
                    className="size-3"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                t('versions.createdOn')
              )}
            </th>
            <th class={`${cell} text-start font-medium`} scope="col">
              {t('versions.message')}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--glass-border)] border-[var(--glass-border)] border-t">
          {props.tags.map((tag) => {
            return (
              <tr class="hover:bg-[var(--glass-hover)]">
                <th class={`${cell} text-start font-semibold`} scope="row">
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      class="wrap-anywhere min-w-0 cursor-pointer text-start hover:underline"
                      onClick={() => props.onOpenTag(tag.name)}
                    >
                      {tag.name}
                    </button>
                    {tag.protected && (
                      <span
                        class="shrink-0 text-fg-muted"
                        title={t('versions.protectedTag')}
                      >
                        <Lock className="size-3" aria-hidden="true" />
                        <span class="sr-only">
                          {t('versions.protectedTag')}
                        </span>
                      </span>
                    )}
                    <VersionActions item={tag} />
                  </div>
                </th>
                <td class={`${cell} text-fg-muted text-xs`}>
                  <CommitFilesLink
                    sha={tag.commit.id ?? tag.commit.short_id}
                    label={tag.commit.short_id}
                    href={props.commitFilesHref(tag.commit)}
                  />
                </td>
                <td class={cell}>
                  {props.project && (
                    <TagPipeline
                      project={props.project}
                      tag={tag}
                      variant="compact"
                    />
                  )}
                </td>
                <td class={`${cell} whitespace-nowrap text-fg-muted text-xs`}>
                  {tag.created_at ? (
                    <time dateTime={tag.created_at}>
                      {new Date(tag.created_at).toLocaleDateString(
                        getLocale(),
                        {
                          dateStyle: 'medium',
                        },
                      )}
                    </time>
                  ) : (
                    '—'
                  )}
                </td>
                <td
                  class={`${cell} wrap-anywhere whitespace-pre-line text-fg-muted text-xs`}
                  data-message={!!tag.message}
                >
                  {tag.message}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
