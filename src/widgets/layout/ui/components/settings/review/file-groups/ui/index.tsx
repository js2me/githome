import { withViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import {
  getFileGroupId,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ReviewFileGroupsSettingsVM } from '../model/vm';
import { FileGroupEditor } from './components/editor';
import { FileGroupRow } from './components/row';
export const ReviewFileGroupsSettings = withViewModel(
  ReviewFileGroupsSettingsVM,
  ({ model }) => {
    const groups = derived(() => reviewFileGroups.items);
    const reorderHelpId = createUniqueId();
    return (
      <section
        class="glass-panel mt-4 rounded-xl p-4"
        aria-labelledby="review-file-groups"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 id="review-file-groups" class="font-semibold text-sm">
            {t('settings.reviewFileGroups')}
          </h4>
          {model.editing !== 'new' && (
            <button
              type="button"
              class="glass-control rounded-lg px-3 py-2 font-semibold text-sm"
              onClick={() => model.startEditing()}
            >
              {t('settings.reviewFileGroupsAdd')}
            </button>
          )}
        </div>
        <p class="mt-1 text-fg-muted text-sm">
          {t('settings.reviewFileGroupsDescription')}
        </p>
        {model.editing === 'new' && <FileGroupEditor model={model} />}

        <p id={reorderHelpId} class="sr-only">
          {t('settings.reviewFileGroupsReorderHelp')}
        </p>
        <p role="status" class="sr-only">
          {model.reorder.announcement}
        </p>
        <ol
          class="mt-3 space-y-2"
          data-reordering={model.reorder.dragging !== null || undefined}
        >
          {groups.value.map((group, index) => {
            const id = getFileGroupId(group);
            return (
              <li
                data-file-group={id}
                class={cn(
                  'relative rounded-lg border border-[var(--glass-border)] p-2',
                  model.reorder.dragging === id && 'opacity-55',
                  model.reorder.dragging &&
                    model.reorder.before === id &&
                    'before:pointer-events-none before:absolute before:inset-x-0 before:-top-[5px] before:h-0.5 before:rounded-full before:bg-brand',
                  model.reorder.dragging &&
                    model.reorder.before === null &&
                    index === groups.value.length - 1 &&
                    'after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-[5px] after:h-0.5 after:rounded-full after:bg-brand',
                )}
              >
                <FileGroupRow
                  group={group}
                  reorder={model.reorder}
                  reorderHelpId={reorderHelpId}
                  onEdit={
                    id !== 'implementation'
                      ? () => model.startEditing(group)
                      : undefined
                  }
                />
                {model.editing === id && <FileGroupEditor model={model} />}
              </li>
            );
          })}
        </ol>
        <div class="mt-4">
          {model.confirmingRestore && (
            <p role="alert" class="mb-2 text-fg-muted text-sm">
              {t('settings.reviewFileGroupsRestoreWarning')}
            </p>
          )}
          <div class="flex flex-wrap gap-2">
            <button
              type="button"
              class="glass-control rounded-lg px-3 py-2 text-sm"
              disabled={reviewFileGroups.isDefault}
              onClick={
                model.confirmingRestore
                  ? model.restoreDefaults
                  : model.requestRestore
              }
            >
              {t(
                model.confirmingRestore
                  ? 'settings.reviewFileGroupsRestoreConfirm'
                  : 'settings.reviewFileGroupsRestoreDefaults',
              )}
            </button>
            {model.confirmingRestore && (
              <button
                type="button"
                class="glass-control rounded-lg px-3 py-2 text-sm"
                onClick={model.cancelRestore}
              >
                {t('common.cancel')}
              </button>
            )}
          </div>
        </div>
      </section>
    );
  },
);
