import { withViewModel } from 'mobx-view-model-react';
import { useId } from 'react';
import { cn } from '@/shared/lib/cn';
import {
  getFileGroupId,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import { ReviewFileGroupsSettingsVM } from '../model/vm';
import { FileGroupEditor } from './components/editor';
import { FileGroupRow } from './components/row';

export const ReviewFileGroupsSettings = withViewModel(
  ReviewFileGroupsSettingsVM,
  ({ model }) => {
    const groups = reviewFileGroups.items;
    const { reorder } = model;
    const reorderHelpId = useId();

    return (
      <section
        className="glass-panel mt-4 rounded-xl p-4"
        aria-labelledby="review-file-groups"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 id="review-file-groups" className="font-semibold text-sm">
            {t('settings.reviewFileGroups')}
          </h4>
          {model.editing !== 'new' && (
            <button
              type="button"
              className="glass-control rounded-lg px-3 py-2 font-semibold text-sm"
              onClick={() => model.startEditing()}
            >
              {t('settings.reviewFileGroupsAdd')}
            </button>
          )}
        </div>
        <p className="mt-1 text-fg-muted text-sm">
          {t('settings.reviewFileGroupsDescription')}
        </p>
        {model.editing === 'new' && <FileGroupEditor model={model} />}

        <p id={reorderHelpId} className="sr-only">
          {t('settings.reviewFileGroupsReorderHelp')}
        </p>
        <p role="status" className="sr-only">
          {reorder.announcement}
        </p>
        <ol
          className="mt-3 space-y-2"
          data-reordering={reorder.dragging !== null || undefined}
        >
          {groups.map((group, index) => {
            const id = getFileGroupId(group);
            return (
              <li
                key={id}
                data-file-group={id}
                className={cn(
                  'relative rounded-lg border border-[var(--glass-border)] p-2',
                  reorder.dragging === id && 'opacity-55',
                  reorder.dragging &&
                    reorder.before === id &&
                    'before:pointer-events-none before:absolute before:inset-x-0 before:-top-[5px] before:h-0.5 before:rounded-full before:bg-brand',
                  reorder.dragging &&
                    reorder.before === null &&
                    index === groups.length - 1 &&
                    'after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-[5px] after:h-0.5 after:rounded-full after:bg-brand',
                )}
              >
                <FileGroupRow
                  group={group}
                  reorder={reorder}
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
        <div className="mt-4">
          {model.confirmingRestore && (
            <p role="alert" className="mb-2 text-fg-muted text-sm">
              {t('settings.reviewFileGroupsRestoreWarning')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="glass-control rounded-lg px-3 py-2 text-sm"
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
                className="glass-control rounded-lg px-3 py-2 text-sm"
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
