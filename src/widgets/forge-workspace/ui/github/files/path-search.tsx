import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubRepositoryModel } from '../../../model/github/repository';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

export const GithubFilePathSearch = observer(
  ({ model }: { model: GithubRepositoryModel }) => {
    const { fileSearch, contentSearch, codeMatches, filePaths } = model;
    const query = contentSearch ? codeMatches : filePaths;
    const label = t(
      contentSearch
        ? 'forge.defaultBranchContentSearch'
        : 'forge.filePathSearch',
    );
    const matches = contentSearch
      ? [
          ...new Set(
            codeMatches.data?.pages.flatMap(({ items }) =>
              items.map(({ path }) => path),
            ),
          ),
        ]
      : model.matchingPaths;

    return (
      <section className="grid min-w-0 gap-2">
        <select
          className="glass-control w-fit rounded px-2 py-1 text-sm"
          aria-label={t('files.searchTheRepository')}
          value={contentSearch ? 'content' : 'path'}
          onChange={(event) =>
            model.setSearchMode(event.target.value === 'content')
          }
        >
          <option value="path">{t('forge.filePathSearch')}</option>
          <option value="content">
            {t('forge.defaultBranchContentSearch')}
          </option>
        </select>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            model.setFileSearch(
              String(new FormData(event.currentTarget).get('path') ?? ''),
            );
          }}
        >
          <input
            key={fileSearch}
            name="path"
            aria-label={label}
            placeholder={label}
            defaultValue={fileSearch}
            className="glass-input min-w-0 flex-1 rounded px-3 py-2 text-sm"
          />
          <button type="submit" className="glass-control rounded px-3 text-sm">
            {t('forge.go')}
          </button>
          {fileSearch && (
            <button
              type="button"
              className="glass-control rounded px-2 text-sm"
              onClick={() => model.setFileSearch('')}
            >
              {t('review.clearSearch')}
            </button>
          )}
        </form>
        {fileSearch && (
          <>
            <ForgeQueryStatus query={query} />
            {!contentSearch && filePaths.data?.truncated && (
              <p className="text-fg-muted text-sm">
                {t('forge.partialFileSearch')}
              </p>
            )}
            {query.data &&
              !matches.length &&
              (!contentSearch || !codeMatches.hasNextPage) && (
                <p className="text-fg-muted text-sm">
                  {t('files.noMatchesFound')}
                </p>
              )}
            <ul className="max-h-48 overflow-auto">
              {matches.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    className="w-full rounded px-3 py-1 text-left font-mono text-xs [overflow-wrap:anywhere] hover:bg-[var(--glass-hover)]"
                    onClick={() => model.openPath(path)}
                  >
                    {path}
                  </button>
                </li>
              ))}
            </ul>
            {contentSearch && <ForgeLoadMore query={codeMatches} />}
          </>
        )}
      </section>
    );
  },
);
