import { ChevronDown, ChevronUp, Pencil } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { presetFileRules } from '@/shared/lib/file-tree/change-file-category';
import {
  type FileGroup,
  reviewFileGroups,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';

const buttonClass = 'glass-control grid size-8 place-items-center rounded-md';

export const FileGroupRow = observer(
  ({
    group,
    canMoveUp,
    canMoveDown,
    onEdit,
  }: {
    group: FileGroup;
    canMoveUp: boolean;
    canMoveDown: boolean;
    onEdit?: () => void;
  }) => {
    const custom = typeof group === 'string' ? undefined : group;
    const id = typeof group === 'string' ? group : group.id;
    const name =
      typeof group === 'string' ? t(`review.fileGroup.${group}`) : group.name;
    const rules = presetFileRules.filter((rule) => rule.category === id);
    const patterns = [
      ...new Set(
        custom?.patterns ?? rules.flatMap((rule) => rule.patterns.map(String)),
      ),
    ];
    const moveUp = t('settings.reviewFileGroupsMoveUp', { group: name });
    const moveDown = t('settings.reviewFileGroupsMoveDown', { group: name });
    const edit = t('settings.reviewFileGroupsEdit', { group: name });

    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <details className="min-w-0">
          <summary className="cursor-pointer break-words py-1 text-sm">
            <span className="font-medium">{name}</span>{' '}
            <span className="text-fg-muted text-xs">
              {t(
                custom
                  ? 'settings.reviewFileGroupsCustom'
                  : 'settings.reviewFileGroupsPreset',
              )}
            </span>
          </summary>
          {patterns.length > 0 && (
            <ul className="mt-1 space-y-1 text-fg-muted text-xs">
              {patterns.map((pattern) => (
                <li key={pattern}>
                  <code className="break-all">{pattern}</code>
                </li>
              ))}
            </ul>
          )}
          {id === 'implementation' && (
            <p className="text-fg-muted text-xs">
              {t('settings.reviewFileGroupsFallback')}
            </p>
          )}
          {rules.some((rule) => rule.generated) && (
            <p className="mt-1 text-fg-muted text-xs">
              {t('settings.reviewFileGroupsGenerated')}
            </p>
          )}
        </details>
        <div className="flex gap-1">
          {onEdit && (
            <button
              type="button"
              className={buttonClass}
              aria-label={edit}
              title={edit}
              onClick={onEdit}
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            className={buttonClass}
            disabled={!canMoveUp}
            aria-label={moveUp}
            title={moveUp}
            onClick={() => reviewFileGroups.move(id, -1)}
          >
            <ChevronUp className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={!canMoveDown}
            aria-label={moveDown}
            title={moveDown}
            onClick={() => reviewFileGroups.move(id, 1)}
          >
            <ChevronDown className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  },
);
