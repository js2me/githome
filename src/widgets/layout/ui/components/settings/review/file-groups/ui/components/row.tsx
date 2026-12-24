import { isCustomFileCategory } from '@/shared/lib/file-tree/change-file-category';
import {
  type FileGroup,
  getFileGroupId,
  getFileGroupPatterns,
  getReviewFileGroupLabel,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ChevronRight, Grip, Pencil } from '@/shared/lib/solid/icons';
import type { FileGroupReorder } from '../../model/reorder';
import { RegexHighlight } from './regex-highlight';

const buttonClass = 'glass-control grid size-8 place-items-center rounded-md';
export const FileGroupRow = (_props: {
  group: FileGroup;
  reorder: FileGroupReorder;
  reorderHelpId: string;
  onEdit?: () => void;
}) => {
  const id = derived(() => getFileGroupId(_props.group));
  const name = derived(() => getReviewFileGroupLabel(id.value));
  const patterns = derived(() => [
    ...new Set(getFileGroupPatterns(_props.group)),
  ]);
  const drag = derived(() =>
    t('settings.reviewFileGroupsReorder', {
      group: name.value,
    }),
  );
  const edit = derived(() =>
    t('settings.reviewFileGroupsEdit', {
      group: name.value,
    }),
  );
  return (
    <div class="relative">
      <details class="group min-w-0">
        <summary
          class={`flex min-h-8 cursor-pointer list-none items-start gap-1.5 break-words py-1.5 text-sm [&::-webkit-details-marker]:hidden ${_props.onEdit ? 'pe-20' : 'pe-10'}`}
        >
          <ChevronRight
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-fg-muted group-open:rotate-90 motion-safe:transition-transform"
          />
          <span class="min-w-0">
            <span class="font-medium">{name.value}</span>{' '}
            <span class="text-fg-muted text-xs">
              {t(
                isCustomFileCategory(id.value)
                  ? 'settings.reviewFileGroupsCustom'
                  : 'settings.reviewFileGroupsPreset',
              )}
            </span>
          </span>
        </summary>
        {patterns.value.length > 0 && (
          <ul class="mt-2 space-y-1.5 text-xs">
            {patterns.value.map((pattern) => (
              <li class="rounded-md bg-[var(--glass-control)] px-2 py-1.5">
                <code class="whitespace-pre-wrap text-[color:var(--syntax-default)] [overflow-wrap:anywhere]">
                  <RegexHighlight value={pattern} />
                </code>
              </li>
            ))}
          </ul>
        )}
        {id.value === 'implementation' && (
          <p class="text-fg-muted text-xs">
            {t('settings.reviewFileGroupsFallback')}
          </p>
        )}
        {id.value === 'generated' && (
          <p class="mt-1 text-fg-muted text-xs">
            {t('settings.reviewFileGroupsGenerated')}
          </p>
        )}
        {id.value !== 'implementation' && !patterns.value.length && (
          <p class="text-fg-muted text-xs">
            {t('settings.reviewFileGroupsNoPatterns')}
          </p>
        )}
      </details>
      <div class="absolute end-0 top-0 flex gap-1">
        {_props.onEdit && (
          <button
            type="button"
            class={buttonClass}
            aria-label={edit.value}
            title={edit.value}
            onClick={_props.onEdit}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          class="grid size-8 cursor-grab touch-none select-none place-items-center rounded-md text-fg-muted hover:text-fg-default active:cursor-grabbing"
          aria-label={drag.value}
          aria-describedby={_props.reorderHelpId}
          aria-keyshortcuts="ArrowUp ArrowDown"
          title={drag.value}
          onPointerDown={(event) => _props.reorder.start(id.value, event)}
          onPointerMove={_props.reorder.movePointer}
          onPointerUp={_props.reorder.drop}
          onPointerCancel={_props.reorder.cancelPointer}
          onLostPointerCapture={_props.reorder.cancelPointer}
          onKeyDown={(event) => _props.reorder.keyDown(id.value, event)}
        >
          <Grip className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
