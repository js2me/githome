import { ArrowDown, ArrowUp, ArrowUpArrowDown, Lock } from '@gravity-ui/icons';
import { Link } from 'mobx-route/react';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import { getLocale, t } from '@/shared/lib/i18n';
import type { RepositoryTag, TagOrder, TagSort } from '../../model/version';

import { TagPipeline } from './tag-pipeline';

type TagsTableProps = {
  tags: readonly RepositoryTag[];
  project: GitLabProjectDC | null;
  onOpenTag: (tag: string) => void;
  commitHref: (commit: RepositoryTag['commit']) => string | undefined;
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

export const TagsTable = ({
  tags,
  project,
  onOpenTag,
  commitHref,
  sort,
  onSort,
}: TagsTableProps) => {
  const NameIcon = sort ? sortIcon(sort, 'name') : undefined;
  const DateIcon = sort ? sortIcon(sort, 'updated') : undefined;
  return (
    <div className="glass-panel overflow-x-auto rounded-lg">
      <table
        aria-label={t('versions.tags')}
        className="w-full min-w-[41rem] border-collapse text-start text-sm"
      >
        <thead className="bg-[var(--glass-hover)] text-fg-muted text-xs">
          <tr>
            <th
              className={`${heading} w-1/4`}
              scope="col"
              aria-sort={sortAria(sort, 'name')}
            >
              {NameIcon ? (
                <button
                  type="button"
                  className={sortButton}
                  onClick={() => onSort('name')}
                >
                  {t('versions.tag')}
                  <NameIcon className="size-3" aria-hidden />
                </button>
              ) : (
                t('versions.tag')
              )}
            </th>
            <th className={`${cell} w-28 text-start font-medium`} scope="col">
              {t('common.commit')}
            </th>
            <th className={`${heading} w-32`} scope="col">
              {t('pipelines.pipeline2')}
            </th>
            <th
              className={`${heading} w-36`}
              scope="col"
              aria-sort={sortAria(sort, 'updated')}
            >
              {DateIcon ? (
                <button
                  type="button"
                  className={sortButton}
                  onClick={() => onSort('updated')}
                >
                  {t('versions.createdOn')}
                  <DateIcon className="size-3" aria-hidden />
                </button>
              ) : (
                t('versions.createdOn')
              )}
            </th>
            <th className={`${cell} text-start font-medium`} scope="col">
              {t('versions.message')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--glass-border)] border-[var(--glass-border)] border-t">
          {tags.map((tag) => {
            const commitLink = commitHref(tag.commit);
            return (
              <tr key={tag.name} className="hover:bg-[var(--glass-hover)]">
                <th className={`${cell} text-start font-semibold`} scope="row">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      className="wrap-anywhere cursor-pointer text-start hover:underline"
                      onClick={() => onOpenTag(tag.name)}
                    >
                      {tag.name}
                    </button>
                    {tag.protected && (
                      <span
                        className="shrink-0 text-fg-muted"
                        title={t('versions.protectedTag')}
                      >
                        <Lock className="size-3" aria-hidden />
                        <span className="sr-only">
                          {t('versions.protectedTag')}
                        </span>
                      </span>
                    )}
                  </div>
                </th>
                <td className={`${cell} text-fg-muted text-xs`}>
                  {commitLink ? (
                    <Link
                      className="font-mono text-fg-link hover:underline"
                      href={commitLink}
                    >
                      {tag.commit.short_id}
                    </Link>
                  ) : (
                    <code>{tag.commit.short_id}</code>
                  )}
                </td>
                <td className={cell}>
                  {project && (
                    <TagPipeline
                      project={project}
                      tag={tag}
                      variant="compact"
                    />
                  )}
                </td>
                <td
                  className={`${cell} whitespace-nowrap text-fg-muted text-xs`}
                >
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
                  className={`${cell} wrap-anywhere whitespace-pre-line text-fg-muted text-xs`}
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
