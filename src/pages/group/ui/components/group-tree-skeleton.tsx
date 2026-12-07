import type { CSSProperties } from 'react';
import { t } from '@/shared/lib/i18n';

export function GroupTreeSkeleton({ depth = 0 }: { depth?: number }) {
  return (
    <div role="status">
      <span className="sr-only">{t('group.loadingGroup')}</span>
      <div
        className="group-tree-skeleton motion-safe:animate-pulse"
        style={{ '--group-depth': Math.min(depth, 8) } as CSSProperties}
        aria-hidden="true"
      >
        <span className="group-tree-name">
          <span className="group-tree-toggle-spacer" />
          <span className="group-tree-skeleton-name">
            <span className="size-5 shrink-0 rounded-md bg-(--color-canvas-emphasis)" />
            <span className="h-3 w-28 min-w-0 rounded-sm bg-(--color-canvas-emphasis)" />
          </span>
        </span>
        <span className="group-tree-description h-3 w-full max-w-44 rounded-sm bg-(--color-canvas-emphasis)" />
        <span className="group-tree-default-branch h-3 w-12 rounded-sm bg-(--color-canvas-emphasis)" />
        <span className="group-tree-last-activity h-3 w-20 rounded-sm bg-(--color-canvas-emphasis)" />
        <span className="group-tree-visibility h-3 w-16 rounded-sm bg-(--color-canvas-emphasis)" />
      </div>
    </div>
  );
}
