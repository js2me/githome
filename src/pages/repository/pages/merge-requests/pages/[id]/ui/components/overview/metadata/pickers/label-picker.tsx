import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import { Check } from '@/shared/lib/solid/icons';
import { LabelChip } from '@/shared/ui/label-chip/ui';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { CreateLabelForm } from './create-label-form';
import { MetadataPopup } from './metadata-popup';
export const LabelPicker = ({ model }: { model: MrMetadataEditor }) => {
  const open = derived(() => model.field === 'labels');
  const candidates = derived(() => model.labelCandidates);
  const labels = derived(() => (open.value ? model.labelsToShow : []));
  const searchLabel = derived(() => t('mrMetadata.searchLabels'));
  const addLabel = derived(() => t('mrMetadata.addLabels'));
  return (
    <MetadataPopup field="labels" model={model} label={addLabel.value}>
      {model.errorMessage && (
        <p
          role="alert"
          class="whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
        >
          {model.errorMessage}
        </p>
      )}
      {model.creatingLabel ? (
        <CreateLabelForm model={model} />
      ) : (
        <>
          <input
            ref={(element) =>
              bindElement(element, () => model.focusPickerInput)
            }
            type="search"
            class="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
            aria-label={searchLabel.value}
            placeholder={searchLabel.value}
            value={model.search}
            onInput={(event) => model.setSearch(event.currentTarget.value)}
          />
          {candidates.value.error && (
            <p role="alert" class="text-[var(--color-danger-fg)] text-xs">
              {candidates.value.error instanceof Error
                ? candidates.value.error.message
                : t('mrMetadata.loadError')}
              <button
                type="button"
                class="ml-2 text-fg-link underline"
                onClick={() => void candidates.value.refetch()}
              >
                {t('common.retry')}
              </button>
            </p>
          )}
          {candidates.value.isLoading ? (
            <p role="status" class="text-fg-muted text-xs">
              {t('common.loading')}
            </p>
          ) : (
            !candidates.value.error &&
            !labels.value.length && (
              <p class="text-fg-muted text-xs">{t('mrMetadata.noMatches')}</p>
            )
          )}
          <ul aria-busy={model.busy} class="grid gap-0.5">
            {labels.value.map((label) => {
              const selected = model.hasLabel(label.name);
              return (
                <li>
                  <button
                    type="button"
                    aria-pressed={selected}
                    disabled={model.busy || !model.canUpdate}
                    class="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-1 text-left hover:bg-[var(--glass-hover)] disabled:opacity-60"
                    onClick={() => void model.toggleLabel(label)}
                  >
                    <span class="grid size-3.5 shrink-0 place-items-center">
                      {selected && (
                        <Check
                          className="size-3.5 text-[var(--glass-accent)]"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span class="grid min-w-0 justify-items-start gap-0.5">
                      <LabelChip label={label} />
                      {label.description && (
                        <span class="text-fg-muted text-xs [overflow-wrap:anywhere]">
                          {label.description}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div class="flex flex-wrap gap-1.5">
            {candidates.value.hasNextPage && (
              <button
                type="button"
                class="glass-control rounded-md px-2 py-1 text-xs"
                disabled={candidates.value.isFetchingNextPage}
                onClick={() => void candidates.value.fetchNextPage()}
              >
                {t('mrMetadata.loadMore')}
              </button>
            )}
            {model.canCreateLabel && (
              <button
                type="button"
                class="glass-control rounded-md px-2 py-1 text-xs"
                disabled={model.busy}
                onClick={model.startLabel}
              >
                {t('mrMetadata.newLabel')}
              </button>
            )}
          </div>
        </>
      )}
    </MetadataPopup>
  );
};
