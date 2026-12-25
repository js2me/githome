import { t } from '@/shared/lib/i18n';
import { ArrowUp } from '@/shared/lib/solid/icons';
export function ReviewBackToTop(props: { onClick: () => void }) {
  const label = () => t('review.backToTop');
  return (
    <button
      class="glass-control mr-back-to-top"
      type="button"
      aria-label={label()}
      title={label()}
      onClick={props.onClick}
    >
      <ArrowUp className="size-4" aria-hidden="true" />
    </button>
  );
}
