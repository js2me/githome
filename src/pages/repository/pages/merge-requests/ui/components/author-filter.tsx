import { createMemo } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import { ChevronDown, Person } from '@/shared/lib/solid/icons';
import { Popup } from '@/shared/ui/popup/ui';
import type { MrList } from '../../model/mr-list';
export const AuthorFilter = ({ model }: { model: MrList }) => {
  const label = createMemo(() => t('review.authorFilter'));
  return (
    <Popup isOpen={model.authorPickerOpen} onClose={model.closeAuthorPicker}>
      <Popup.Trigger>
        {(ref) => (
          <button
            ref={(element) =>
              bindElement(element, () => (node) => {
                model.authorFilterTrigger(node);
                ref(node);
              })
            }
            class={cn(
              'glass-control flex h-10 max-w-52 cursor-pointer items-center gap-2 rounded-md px-3 text-sm',
              model.appliedAuthor && 'text-[var(--glass-accent)]',
            )}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={model.authorPickerOpen}
            aria-label={
              model.appliedAuthor
                ? `${label()} (@${model.appliedAuthor})`
                : label()
            }
            onClick={model.toggleAuthorPicker}
          >
            <Person className="size-4 shrink-0" aria-hidden="true" />
            <span class="truncate">
              {model.appliedAuthor
                ? `@${model.appliedAuthor}`
                : t('review.author')}
            </span>
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          </button>
        )}
      </Popup.Trigger>
      <Popup.Panel
        ariaLabel={label()}
        className="start-0 w-[min(18rem,calc(100vw-4rem))] space-y-2 p-2 sm:start-auto sm:end-0"
      >
        <input
          ref={(element) => bindElement(element, () => model.focusAuthorSearch)}
          type="search"
          class="glass-input w-full rounded-md px-2 py-1.5 text-sm"
          aria-label={t('mrMetadata.searchUsers')}
          placeholder={t('mrMetadata.searchUsers')}
          value={model.authorSearchText}
          onInput={(event) =>
            model.setAuthorSearchText(event.currentTarget.value)
          }
        />
        {model.appliedAuthor && (
          <button
            type="button"
            class="glass-control rounded-md px-2 py-1 text-sm"
            onClick={() => model.selectAuthor()}
          >
            {t('review.allAuthors')}
          </button>
        )}
        {model.authorInputTerm.length >= 2 &&
          (model.authorInputTerm !== model.authorSearchTerm ||
          model.authorSearchQuery.isLoading ? (
            <p role="status" class="px-2 text-fg-muted text-sm">
              {t('common.loading')}
            </p>
          ) : model.authorSearchQuery.error ? (
            <div role="alert" class="px-2 text-sm">
              {t('review.authorSearchFailed')}{' '}
              <button
                type="button"
                class="text-fg-link underline"
                onClick={() => void model.authorSearchQuery.refetch()}
              >
                {t('common.retry')}
              </button>
            </div>
          ) : model.authorSearchQuery.data?.length ? (
            <ul class="max-h-52 overflow-y-auto overscroll-contain">
              {model.authorSearchQuery.data.map(({ name, username }) => (
                <li>
                  <button
                    type="button"
                    class="grid w-full rounded-md px-2 py-1.5 text-start text-sm hover:bg-[var(--glass-hover)]"
                    onClick={() => model.selectAuthor(username)}
                  >
                    <span class="truncate">{name}</span>
                    <span class="truncate text-fg-muted">@{username}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" class="px-2 text-fg-muted text-sm">
              {t('mrMetadata.noMatches')}
            </p>
          ))}
      </Popup.Panel>
    </Popup>
  );
};
