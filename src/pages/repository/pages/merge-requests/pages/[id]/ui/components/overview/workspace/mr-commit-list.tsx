import { CodeCommits } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { getLocale, t } from '@/shared/lib/i18n';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { MrCommits } from '../../../../model/changes/mr-commits';

export const MrCommitList = observer(
  ({
    model,
    onSelect,
    disabled = false,
    inPicker = false,
  }: {
    model: MrCommits;
    onSelect?: (id: string) => void;
    disabled?: boolean;
    inPicker?: boolean;
  }) => (
    <div className="mr-commit-list">
      {model.query.isLoading && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {model.query.error && (
        <StatusMessage error>
          {model.query.error.message}{' '}
          {(!inPicker || !model.query.isFetchNextPageError) && (
            <button
              type="button"
              className="cursor-pointer underline disabled:cursor-default disabled:opacity-50"
              disabled={disabled}
              onClick={() => void model.query.refetch()}
            >
              {t('common.retry')}
            </button>
          )}
        </StatusMessage>
      )}
      {!model.query.isLoading && !model.query.error && !model.items.length && (
        <p className="mr-pane-message">{t('workbench.noCommits')}</p>
      )}
      {model.items.length > 0 && (
        <ul>
          {model.items.map((commit) => {
            const content = (
              <>
                <CodeCommits
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <strong
                    className="mr-commit-message block break-words font-medium"
                    title={onSelect ? commit.title : undefined}
                  >
                    {commit.title}
                  </strong>
                  <span className="mt-0.5 flex flex-wrap gap-x-2 text-fg-muted text-xs">
                    <span>{commit.author_name}</span>
                    {(commit.committed_date || inPicker) && (
                      <span
                        className={
                          inPicker
                            ? 'inline-flex gap-x-2 whitespace-nowrap'
                            : undefined
                        }
                      >
                        {commit.committed_date && (
                          <time dateTime={commit.committed_date}>
                            {new Intl.DateTimeFormat(getLocale(), {
                              dateStyle: 'medium',
                            }).format(new Date(commit.committed_date))}
                          </time>
                        )}
                        {inPicker && (
                          <code title={commit.id}>{commit.short_id}</code>
                        )}
                      </span>
                    )}
                  </span>
                </span>
              </>
            );
            return (
              <li
                key={commit.id}
                className={
                  inPicker ? undefined : 'flex items-center gap-1.5 pe-2'
                }
              >
                {onSelect ? (
                  <button
                    className="mr-commit-row"
                    type="button"
                    aria-current={
                      model.selectedId === commit.id ? 'true' : undefined
                    }
                    disabled={disabled}
                    onClick={() => onSelect(commit.id)}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="mr-commit-row">{content}</div>
                )}
                {!inPicker && (
                  <CommitFilesLink
                    sha={commit.id}
                    label={commit.short_id}
                    href={model.filesHref(commit.id)}
                    className="shrink-0 text-xs"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!inPicker && model.query.hasNextPage && (
        <button
          type="button"
          className="glass-control m-1 rounded-md px-2 py-1 text-xs"
          onClick={model.loadMore}
          disabled={disabled || model.query.isFetching}
        >
          {t('home.showMore')}
        </button>
      )}
    </div>
  ),
);
