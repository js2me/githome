import { ArrowUp } from '@gravity-ui/icons';
import { t } from '@/shared/lib/i18n';

export function ReviewBackToTop({ onClick }: { onClick: () => void }) {
  const label = t('review.backToTop');
  return (
    <button
      className="glass-control mr-back-to-top"
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <ArrowUp className="size-4" aria-hidden />
    </button>
  );
}
