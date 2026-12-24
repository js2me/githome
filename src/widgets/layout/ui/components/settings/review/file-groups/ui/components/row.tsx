import { createMemo } from 'solid-js';
import { isCustomFileCategory } from '@/shared/lib/file-tree/change-file-category';
import {
  type FileGroup,
  getFileGroupId,
  getFileGroupPatterns,
  getReviewFileGroupLabel,
} from '@/shared/lib/file-tree/grouping/preferences';
import { t } from '@/shared/lib/i18n';
import { ChevronRight, Grip, Pencil } from '@/shared/lib/solid/icons';
import type { FileGroupReorder } from '../../model/reorder';
import { RegexHighlight } from './regex-highlight';

const buttonClass = 'glass-control grid size-8 place-items-center rounded-md';
export const FileGroupRow = (props: {
  group: FileGroup;
  reorder: FileGroupReorder;
  reorderHelpId: string;
  onEdit?: () => void;
}) => {
  const id = createMemo(() => getFileGroupId(props.group));
  const name = createMemo(() => getReviewFileGroupLabel(id()));
  const patterns = createMemo(() => [
    ...new Set(getFileGroupPatterns(props.group)),
  ]);
  const drag = createMemo(() =>
    t('settings.reviewFileGroupsReorder', {
      group: name(),
    }),
  );
  const edit = createMemo(() =>
    t('settings.reviewFileGroupsEdit', {
      group: name(),
    }),
  );
  return (
    <div class="relative">
      <details class="group min-w-0">
        <summary
          class={`flex min-h-8 cursor-pointer list-none items-start gap-1.5 break-words py-1.5 text-sm [&::-webkit-details-marker]:hidden ${props.onEdit ? 'pe-20' : 'pe-10'}`}
        >
          <ChevronRight
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-fg-muted group-open:rotate-90 motion-safe:transition-transform"
          />
          <span class="min-w-0">
            <span class="font-medium">{name()}</span>{' '}
            <span class="text-fg-muted text-xs">
              {t(
                isCustomFileCategory(id())
                  ? 'settings.reviewFileGroupsCustom'
                  : 'settings.reviewFileGroupsPreset',
              )}
            </span>
          </span>
        </summary>
        {patterns().length > 0 && (
          <ul class="mt-2 space-y-1.5 text-xs">
            {patterns().map((pattern) => (
              <li class="rounded-md bg-[var(--glass-control)] px-2 py-1.5">
                <code class="whitespace-pre-wrap text-[color:var(--syntax-default)] [overflow-wrap:anywhere]">
                  <RegexHighlight value={pattern} />
                </code>
              </li>
            ))}
          </ul>
        )}
        {id() === 'implementation' && (
          <p class="text-fg-muted text-xs">
            {t('settings.reviewFileGroupsFallback')}
          </p>
        )}
        {id() === 'generated' && (
          <p class="mt-1 text-fg-muted text-xs">
            {t('settings.reviewFileGroupsGenerated')}
          </p>
        )}
        {id() !== 'implementation' && !patterns().length && (
          <p class="text-fg-muted text-xs">
            {t('settings.reviewFileGroupsNoPatterns')}
          </p>
        )}
      </details>
      <div class="absolute end-0 top-0 flex gap-1">
        {props.onEdit && (
          <button
            type="button"
            class={buttonClass}
            aria-label={edit()}
            title={edit()}
            onClick={props.onEdit}
          >
            <Pencil className="size-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          class="grid size-8 cursor-grab touch-none select-none place-items-center rounded-md text-fg-muted hover:text-fg-default active:cursor-grabbing"
          aria-label={drag()}
          aria-describedby={props.reorderHelpId}
          aria-keyshortcuts="ArrowUp ArrowDown"
          title={drag()}
          onPointerDown={(event) => props.reorder.start(id(), event)}
          onPointerMove={props.reorder.movePointer}
          onPointerUp={props.reorder.drop}
          onPointerCancel={props.reorder.cancelPointer}
          onLostPointerCapture={props.reorder.cancelPointer}
          onKeyDown={(event) => props.reorder.keyDown(id(), event)}
        >
          <Grip className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
