import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { File } from '@/shared/lib/solid/icons';
import { GitDiffVM } from '../../../model/vm';

export const FileViewToggle = (props: { fileKey?: string }) => {
  const pager = useViewModel(GitDiffVM).pager;
  return (
    <button
      type="button"
      class="glass-control git-diff-single-toggle inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md font-semibold text-xs"
      classList={{
        'size-7': Boolean(props.fileKey),
        'h-8 px-2': !props.fileKey,
      }}
      title={t(pager.enabled ? 'reviewPaging.all' : 'reviewPaging.one')}
      aria-label={t('reviewPaging.one')}
      aria-pressed={pager.enabled}
      onClick={() => pager.toggle(props.fileKey)}
    >
      <File className="size-4" aria-hidden="true" />
      {!props.fileKey && t('reviewPaging.one')}
    </button>
  );
};
