import { t } from '@/shared/lib/i18n';
export function MergeRequestLink(props: {
  iid: number;
  className: string;
  onOpen: (iid: number) => void;
}) {
  return (
    <button
      type="button"
      class={props.className}
      title={t('pipelines.openMergeRequest2', {
        v1: props.iid,
      })}
      onClick={() => props.onOpen(props.iid)}
    >
      {t('pipelines.mergeRequest2', {
        v1: props.iid,
      })}
    </button>
  );
}
