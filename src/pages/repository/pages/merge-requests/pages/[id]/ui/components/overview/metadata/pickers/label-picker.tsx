import { Check } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { LabelChip } from '@/widgets/request-review/ui/components/metadata/label-chip';
import type { MrMetadataEditor } from '../../../../../model/metadata/editor';
import { CreateLabelForm } from './create-label-form';
import { MetadataPopup } from './metadata-popup';

export const LabelPicker = observer(
  ({ model }: { model: MrMetadataEditor }) => {
    const open = model.field === 'labels';
    const candidates = model.labelCandidates;
    const labels = open ? model.labelsToShow : [];
    const searchLabel = t('mrMetadata.searchLabels');
    const addLabel = t('mrMetadata.addLabels');

    return (
      <MetadataPopup field="labels" model={model} label={addLabel}>
        {model.errorMessage && (
          <p
            role="alert"
            className="whitespace-pre-line text-[var(--color-danger-fg)] text-xs"
          >
            {model.errorMessage}
          </p>
        )}
        {model.creatingLabel ? (
          <CreateLabelForm model={model} />
        ) : (
          <>
            <input
              ref={model.focusPickerInput}
              type="search"
              className="glass-input w-full rounded-lg px-2 py-1.5 text-sm"
              aria-label={searchLabel}
              placeholder={searchLabel}
              value={model.search}
              onChange={(event) => model.setSearch(event.currentTarget.value)}
            />
            {candidates.error && (
              <p role="alert" className="text-[var(--color-danger-fg)] text-xs">
                {candidates.error instanceof Error
                  ? candidates.error.message
                  : t('mrMetadata.loadError')}
                <button
                  type="button"
                  className="ml-2 text-fg-link underline"
                  onClick={() => void candidates.refetch()}
                >
                  {t('common.retry')}
                </button>
              </p>
            )}
            {candidates.isLoading ? (
              <p role="status" className="text-fg-muted text-xs">
                {t('common.loading')}
              </p>
            ) : (
              !candidates.error &&
              !labels.length && (
                <p className="text-fg-muted text-xs">
                  {t('mrMetadata.noMatches')}
                </p>
              )
            )}
            <ul aria-busy={model.busy} className="grid gap-0.5">
              {labels.map((label) => {
                const selected = model.hasLabel(label.name);
                return (
                  <li key={label.name}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      disabled={model.busy || !model.canUpdate}
                      className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 py-1 text-left hover:bg-[var(--glass-hover)] disabled:opacity-60"
                      onClick={() => void model.toggleLabel(label)}
                    >
                      <span className="grid size-3.5 shrink-0 place-items-center">
                        {selected && (
                          <Check
                            className="size-3.5 text-[var(--glass-accent)]"
                            aria-hidden
                          />
                        )}
                      </span>
                      <span className="grid min-w-0 justify-items-start gap-0.5">
                        <LabelChip label={label} />
                        {label.description && (
                          <span className="text-fg-muted text-xs [overflow-wrap:anywhere]">
                            {label.description}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-1.5">
              {candidates.hasNextPage && (
                <button
                  type="button"
                  className="glass-control rounded-md px-2 py-1 text-xs"
                  disabled={candidates.isFetchingNextPage}
                  onClick={() => void candidates.fetchNextPage()}
                >
                  {t('mrMetadata.loadMore')}
                </button>
              )}
              {model.canCreateLabel && (
                <button
                  type="button"
                  className="glass-control rounded-md px-2 py-1 text-xs"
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
  },
);
