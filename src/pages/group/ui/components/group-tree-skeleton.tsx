import { type JSX, mergeProps } from 'solid-js';
import { t } from '@/shared/lib/i18n';
export function GroupTreeSkeleton(_props: { depth?: number }) {
  const _values = mergeProps(
    {
      depth: 0,
    },
    _props,
  );
  return (
    <div role="status">
      <span class="sr-only">{t('group.loadingGroup')}</span>
      <div
        class="group-tree-skeleton motion-safe:animate-pulse"
        style={
          {
            '--group-depth': Math.min(_values.depth, 8),
          } as JSX.CSSProperties
        }
        aria-hidden="true"
      >
        <span class="group-tree-name">
          <span class="group-tree-toggle-spacer" />
          <span class="group-tree-skeleton-name">
            <span class="size-5 shrink-0 rounded-md bg-(--color-canvas-emphasis)" />
            <span class="h-3 w-28 min-w-0 rounded-sm bg-(--color-canvas-emphasis)" />
          </span>
        </span>
        <span class="group-tree-description h-3 w-full max-w-44 rounded-sm bg-(--color-canvas-emphasis)" />
        <span class="group-tree-default-branch h-3 w-12 rounded-sm bg-(--color-canvas-emphasis)" />
        <span class="group-tree-last-activity h-3 w-20 rounded-sm bg-(--color-canvas-emphasis)" />
        <span class="group-tree-visibility h-3 w-16 rounded-sm bg-(--color-canvas-emphasis)" />
      </div>
    </div>
  );
}
