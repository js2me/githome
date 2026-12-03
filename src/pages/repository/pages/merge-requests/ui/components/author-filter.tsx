import { ChevronDown, Person } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrList } from '../../model/mr-list';

export const AuthorFilter = observer(({ model }: { model: MrList }) => {
  const {
    appliedAuthor,
    authorPickerOpen: open,
    authorSearchQuery: query,
  } = model;
  const label = t('review.authorFilter');

  return (
    <Popup isOpen={open} onClose={model.closeAuthorPicker}>
      <Popup.Trigger>
        {(ref) => (
          <button
            ref={(node) => {
              model.authorFilterTrigger(node);
              ref(node);
            }}
            className={cn(
              'glass-control flex h-10 max-w-52 cursor-pointer items-center gap-2 rounded-md px-3 text-sm',
              appliedAuthor && 'text-[var(--glass-accent)]',
            )}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={appliedAuthor ? `${label} (@${appliedAuthor})` : label}
            onClick={model.toggleAuthorPicker}
          >
            <Person className="size-4 shrink-0" aria-hidden />
            <span className="truncate">
              {appliedAuthor ? `@${appliedAuthor}` : t('review.author')}
            </span>
            <ChevronDown className="size-3 shrink-0" aria-hidden />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        ariaLabel={label}
        className="start-0 w-[min(18rem,calc(100vw-4rem))] space-y-2 p-2 sm:start-auto sm:end-0"
      >
        <input
          ref={model.focusAuthorSearch}
          type="search"
          className="glass-input w-full rounded-md px-2 py-1.5 text-sm"
          aria-label={t('mrMetadata.searchUsers')}
          placeholder={t('mrMetadata.searchUsers')}
          value={model.authorSearchText}
          onChange={(event) =>
            model.setAuthorSearchText(event.currentTarget.value)
          }
        />
        {appliedAuthor && (
          <button
            type="button"
            className="glass-control rounded-md px-2 py-1 text-sm"
            onClick={() => model.selectAuthor()}
          >
            {t('review.allAuthors')}
          </button>
        )}
        {model.authorInputTerm.length >= 2 &&
          (model.authorInputTerm !== model.authorSearchTerm ||
          query.isLoading ? (
            <p role="status" className="px-2 text-fg-muted text-sm">
              {t('common.loading')}
            </p>
          ) : query.error ? (
            <div role="alert" className="px-2 text-sm">
              {t('review.authorSearchFailed')}{' '}
              <button
                type="button"
                className="text-fg-link underline"
                onClick={() => void query.refetch()}
              >
                {t('common.retry')}
              </button>
            </div>
          ) : query.data?.length ? (
            <ul className="max-h-52 overflow-y-auto overscroll-contain">
              {query.data.map(({ id, name, username }) => (
                <li key={id}>
                  <button
                    type="button"
                    className="grid w-full rounded-md px-2 py-1.5 text-start text-sm hover:bg-[var(--glass-hover)]"
                    onClick={() => model.selectAuthor(username)}
                  >
                    <span className="truncate">{name}</span>
                    <span className="truncate text-fg-muted">@{username}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="px-2 text-fg-muted text-sm">
              {t('mrMetadata.noMatches')}
            </p>
          ))}
      </Popup.Panel>
    </Popup>
  );
});
