import { t } from '@/shared/lib/i18n';
import { Lock } from '@/shared/lib/solid/icons';

export function InternalNoteLabel(props: { reply?: boolean }) {
  return (
    <span
      data-internal-note
      class="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-400/10 px-1.5 py-0.5 font-medium text-amber-900 text-xs dark:text-amber-200"
      title={t('discussion.internalHint')}
    >
      <Lock aria-hidden="true" className="size-3 shrink-0" />
      {t(props.reply ? 'discussion.internalReply' : 'discussion.internalNote')}
    </span>
  );
}
