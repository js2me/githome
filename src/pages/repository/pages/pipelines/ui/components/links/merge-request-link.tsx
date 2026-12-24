import { t } from '@/shared/lib/i18n';
export function MergeRequestLink(_props: {
  iid: number;
  className: string;
  onOpen: (iid: number) => void;
}) {
  return (
    <button
      type="button"
      class={_props.className}
      title={t('pipelines.openMergeRequest2', {
        v1: _props.iid,
      })}
      onClick={() => _props.onOpen(_props.iid)}
    >
      {t('pipelines.mergeRequest2', {
        v1: _props.iid,
      })}
    </button>
  );
}
