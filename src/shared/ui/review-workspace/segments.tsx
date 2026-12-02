import { t } from '@/shared/lib/i18n';

export type ReviewPanel = 'description' | 'discussion' | 'commits';

export function ReviewSegments({
  panels,
  current,
  onSelect,
}: {
  panels: ReadonlyArray<{
    id: ReviewPanel;
    label: string;
    count: number | null;
    unread?: boolean;
  }>;
  current: ReviewPanel;
  onSelect: (id: ReviewPanel) => void;
}) {
  return (
    <div
      className="mr-overview-segments mr-segments"
      role="group"
      aria-label={t('review.mergeRequestSections')}
    >
      {panels.map(({ id, label, count, unread }) => (
        <button
          key={id}
          type="button"
          aria-pressed={current === id}
          onClick={() => onSelect(id)}
        >
          {label}
          {count != null && <span className="text-fg-muted">{count}</span>}
          {unread && (
            <span className="mr-segment-unread">
              <span className="sr-only">{t('review.unreadDiscussion')}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
