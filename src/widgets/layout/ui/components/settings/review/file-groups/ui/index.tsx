import { withViewModel } from 'mobx-view-model-react';
import { reviewFileGroups } from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import { ReviewFileGroupsSettingsVM } from '../model/vm';
import { FileGroupEditor } from './components/editor';
import { FileGroupRow } from './components/row';

export const ReviewFileGroupsSettings = withViewModel(
  ReviewFileGroupsSettingsVM,
  ({ model }) => {
    const groups = reviewFileGroups.items;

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

        <ol className="mt-3 space-y-2">
          {groups.map((group, index) => {
            const custom = typeof group === 'string' ? undefined : group;
            const id = typeof group === 'string' ? group : group.id;
            return (
              <li
                key={id}
                className="rounded-lg border border-[var(--glass-border)] p-2"
              >
                <FileGroupRow
                  group={group}
                  canMoveUp={index > 0}
                  canMoveDown={index < groups.length - 1}
                  onEdit={custom ? () => model.startEditing(custom) : undefined}
                />
                {custom && model.editing === id && (
                  <FileGroupEditor model={model} />
                )}
              </li>
            );
          })}
        </ol>
      </section>
    );
  },
);
