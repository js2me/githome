import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { FilesPageVM } from '../../../model/vm';

const input = 'glass-input w-full min-w-0 rounded-lg px-3 py-2 font-mono';
export const CommitFields = () => {
  const model = useViewModel(FilesPageVM);
  const queue = model.operations.queue;
  return (
    <>
      <label class="grid gap-1">
        {t('files.message')}
        <textarea
          name="message"
          onInput={(event) => queue?.setMessage(event.currentTarget.value)}
          class={input}
          value={queue?.message ?? ''}
          required
          rows={2}
        />
      </label>
      <label class="wrap-anywhere grid gap-1">
        {model.branchRef
          ? t('files.commitTo', { branch: model.branchRef })
          : t('files.branch')}
        <input
          name="branch"
          onInput={(event) => queue?.setBranch(event.currentTarget.value)}
          class={input}
          required
          value={queue?.branch ?? model.branchRef ?? 'main'}
        />
      </label>
    </>
  );
};
