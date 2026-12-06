import { t } from '@/shared/lib/i18n';

export function MergeRequestLink({
  iid,
  className,
  onOpen,
}: {
  iid: number;
  className: string;
  onOpen: (iid: number) => void;
}) {
  return (
    <button
      type="button"
      className={className}
      title={t('pipelines.openMergeRequest2', { v1: iid })}
      onClick={() => onOpen(iid)}
    >
      {t('pipelines.mergeRequest2', { v1: iid })}
    </button>
  );
}
