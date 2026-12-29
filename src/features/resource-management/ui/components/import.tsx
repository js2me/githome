import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../model/vm';
import { DestinationPicker } from './destination';
export function ImportFields() {
  const model = useViewModel(ResourceVM);
  const group = model.action === 'importGroup';
  const control = 'glass-input min-w-0 rounded-lg px-3 py-2';
  return (
    <>
      <p class="text-fg-muted text-xs">{t('management.importHint')}</p>
      <DestinationPicker group={group} />
      <label class="grid gap-1">
        {t('group.name')}
        <input class={control} name="name" required />
      </label>
      <label class="grid gap-1">
        {t('group.path')}
        <input class={control} name="path" required />
      </label>
      <label class="grid gap-1">
        {t('management.archiveFile')}
        <input
          class={control}
          name="file"
          type="file"
          accept=".tar.gz,.tgz,application/gzip"
          required
        />
      </label>
    </>
  );
}
