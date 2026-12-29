import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../model/vm';
export function ExportControls() {
  const model = useViewModel(ResourceVM);
  const tools = model.tools!;
  return (
    <div class="grid gap-3">
      <p class="text-fg-muted">
        {t(
          model.resource?.kind === 'groups'
            ? 'management.groupExport'
            : 'management.projectExport',
        )}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="glass-primary rounded-lg px-3 py-2"
          onClick={tools.start}
        >
          {t('management.startExport')}
        </button>
        {model.resource?.kind === 'projects' && (
          <button
            type="button"
            class="glass-control rounded-lg px-3 py-2"
            onClick={tools.check}
          >
            {t('management.check')}
          </button>
        )}
        <button
          type="button"
          class="glass-control rounded-lg px-3 py-2"
          onClick={tools.download}
        >
          {t('management.download')}
        </button>
      </div>
      {model.resource?.kind === 'projects' && (
        <button
          type="button"
          class="glass-control rounded-lg px-3 py-2"
          onClick={tools.checkImport}
        >
          {t('management.checkImport')}
        </button>
      )}
      <p role="status">{tools.message}</p>
    </div>
  );
}
