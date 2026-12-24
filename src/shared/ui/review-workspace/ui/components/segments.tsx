import type { JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
export type ReviewPanel = 'description' | 'discussion' | 'commits' | 'chat';
export function ReviewSegments(_props: {
  panels: ReadonlyArray<{
    id: ReviewPanel;
    label: string;
    count: number | null;
    unread?: boolean;
    icon?: JSX.Element;
  }>;
  current: ReviewPanel;
  onSelect: (id: ReviewPanel) => void;
}) {
  return (
    <div
      class="mr-overview-segments mr-segments"
      role="group"
      aria-label={t('review.mergeRequestSections')}
    >
      {_props.panels.map(({ id, label, count, unread, icon }) => (
        <button
          type="button"
          aria-pressed={_props.current === id}
          onClick={() => _props.onSelect(id)}
        >
          {icon}
          {label}
          {count != null && <span class="text-fg-muted">{count}</span>}
          {unread && (
            <span class="mr-segment-unread">
              <span class="sr-only">{t('review.unreadDiscussion')}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
