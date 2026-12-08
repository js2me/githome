import { ChevronRight, Grip, Pencil } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { isCustomFileCategory } from '@/shared/lib/file-tree/change-file-category';
import {
  type FileGroup,
  getFileGroupId,
  getFileGroupPatterns,
  getReviewFileGroupLabel,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import type { FileGroupReorder } from '../../model/reorder';
import { RegexHighlight } from './regex-highlight';

const buttonClass = 'glass-control grid size-8 place-items-center rounded-md';

export const FileGroupRow = observer(
  ({
    group,
    reorder,
    reorderHelpId,
    onEdit,
  }: {
    group: FileGroup;
    reorder: FileGroupReorder;
    reorderHelpId: string;
    onEdit?: () => void;
  }) => {
    const id = getFileGroupId(group);
    const name = getReviewFileGroupLabel(id);
    const patterns = [...new Set(getFileGroupPatterns(group))];
    const drag = t('settings.reviewFileGroupsReorder', { group: name });
    const edit = t('settings.reviewFileGroupsEdit', { group: name });

    return (
      <div className="relative">
        <details className="group min-w-0">
          <summary
            className={`flex min-h-8 cursor-pointer list-none items-start gap-1.5 break-words py-1.5 text-sm [&::-webkit-details-marker]:hidden ${
              onEdit ? 'pe-20' : 'pe-10'
            }`}
          >
            <ChevronRight
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-fg-muted group-open:rotate-90 motion-safe:transition-transform"
            />
            <span className="min-w-0">
              <span className="font-medium">{name}</span>{' '}
              <span className="text-fg-muted text-xs">
                {t(
                  isCustomFileCategory(id)
                    ? 'settings.reviewFileGroupsCustom'
                    : 'settings.reviewFileGroupsPreset',
                )}
              </span>
            </span>
          </summary>
          {patterns.length > 0 && (
            <ul className="mt-2 space-y-1.5 text-xs">
              {patterns.map((pattern) => (
                <li
                  key={pattern}
                  className="rounded-md bg-[var(--glass-control)] px-2 py-1.5"
                >
                  <code className="whitespace-pre-wrap text-[color:var(--syntax-default)] [overflow-wrap:anywhere]">
                    <RegexHighlight value={pattern} />
                  </code>
                </li>
              ))}
            </ul>
          )}
          {id === 'implementation' && (
            <p className="text-fg-muted text-xs">
              {t('settings.reviewFileGroupsFallback')}
            </p>
          )}
          {id === 'generated' && (
            <p className="mt-1 text-fg-muted text-xs">
              {t('settings.reviewFileGroupsGenerated')}
            </p>
          )}
          {id !== 'implementation' && !patterns.length && (
            <p className="text-fg-muted text-xs">
              {t('settings.reviewFileGroupsNoPatterns')}
            </p>
          )}
        </details>
        <div className="absolute end-0 top-0 flex gap-1">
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
            className="grid size-8 cursor-grab touch-none select-none place-items-center rounded-md text-fg-muted hover:text-fg-default active:cursor-grabbing"
            aria-label={drag}
            aria-describedby={reorderHelpId}
            aria-keyshortcuts="ArrowUp ArrowDown"
            title={drag}
            onPointerDown={(event) => reorder.start(id, event)}
            onPointerMove={reorder.movePointer}
            onPointerUp={reorder.drop}
            onPointerCancel={reorder.cancelPointer}
            onLostPointerCapture={reorder.cancelPointer}
            onKeyDown={(event) => reorder.keyDown(id, event)}
          >
            <Grip className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  },
);
