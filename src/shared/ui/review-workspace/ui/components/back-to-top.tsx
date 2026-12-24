import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { ArrowUp } from '@/shared/lib/solid/icons';
export function ReviewBackToTop(_props: { onClick: () => void }) {
  const label = derived(() => t('review.backToTop'));
  return (
    <button
      class="glass-control mr-back-to-top"
      type="button"
      aria-label={label.value}
      title={label.value}
      onClick={_props.onClick}
    >
      <ArrowUp className="size-4" aria-hidden="true" />
    </button>
  );
}
