import { getLocale, t } from '@/shared/lib/i18n';
import { CodeCommits } from '@/shared/lib/solid/icons';
import { CommitFilesLink } from '@/shared/ui/commit-files-link/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import type { MrCommits } from '../../../../model/changes/mr-commits';
export const MrCommitList = (props: {
  model: MrCommits;
  onSelect?: (id: string) => void;
  disabled?: boolean;
  inPicker?: boolean;
}) => {
  const model = props.model;
  return (
    <div class="mr-commit-list">
      {model.query.isLoading && (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      )}
      {model.query.error && (
        <StatusMessage error>
          {model.query.error.message}{' '}
          {(!props.inPicker || !model.query.isFetchNextPageError) && (
            <button
              type="button"
              class="cursor-pointer underline disabled:cursor-default disabled:opacity-50"
              disabled={props.disabled}
              onClick={() => void model.query.refetch()}
            >
              {t('common.retry')}
            </button>
          )}
        </StatusMessage>
      )}
      {!model.query.isLoading && !model.query.error && !model.items.length && (
        <p class="mr-pane-message">{t('workbench.noCommits')}</p>
      )}
      {model.items.length > 0 && (
        <ul>
          {model.items.map((commit) => {
            const content = (
              <>
                <CodeCommits
                  className="size-4 shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
                <span class="min-w-0 flex-1">
                  <strong
                    class="mr-commit-message block break-words font-medium"
                    title={props.onSelect ? commit.title : undefined}
                  >
                    {commit.title}
                  </strong>
                  <span class="mt-0.5 flex flex-wrap gap-x-2 text-fg-muted text-xs">
                    <span>{commit.author_name}</span>
                    {(commit.committed_date || props.inPicker) && (
                      <span
                        class={
                          props.inPicker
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
                        {props.inPicker && (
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
                class={
                  props.inPicker ? undefined : 'flex items-center gap-1.5 pe-2'
                }
              >
                {props.onSelect ? (
                  <button
                    class="mr-commit-row"
                    type="button"
                    aria-current={
                      model.selectedId === commit.id ? 'true' : undefined
                    }
                    disabled={props.disabled}
                    onClick={() => props.onSelect?.(commit.id)}
                  >
                    {content}
                  </button>
                ) : (
                  <div class="mr-commit-row">{content}</div>
                )}
                {!props.inPicker && (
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
      {!props.inPicker && model.query.hasNextPage && (
        <button
          type="button"
          class="glass-control m-1 rounded-md px-2 py-1 text-xs"
          onClick={model.loadMore}
          disabled={props.disabled || model.query.isFetching}
        >
          {t('home.showMore')}
        </button>
      )}
    </div>
  );
};
