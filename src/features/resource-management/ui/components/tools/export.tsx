import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ResourceVM } from '../../../model/vm';
export function ExportControls() {
  const model = useViewModel(ResourceVM);
  const tools = model.tools!;
  return (
    <div class="resource-stack">
      <p class="gh-hint">
        {t(
          model.resource?.kind === 'groups'
            ? 'management.groupExport'
            : 'management.projectExport',
        )}
      </p>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="gh-btn"
          classList={{ 'gh-btn-primary': !tools.groupExportRequested }}
          disabled={tools.exporting}
          onClick={tools.start}
        >
          {t(
            tools.groupExportRequested
              ? 'management.exportAgain'
              : 'management.startExport',
          )}
        </button>
        {model.resource?.kind === 'projects' && (
          <button type="button" class="gh-btn" onClick={tools.check}>
            {t('management.check')}
          </button>
        )}
        <button
          type="button"
          class="gh-btn"
          classList={{ 'gh-btn-primary': tools.groupExportRequested }}
          onClick={tools.download}
        >
          {t('management.download')}
        </button>
      </div>
      {model.resource?.kind === 'projects' && (
        <button type="button" class="gh-btn" onClick={tools.checkImport}>
          {t('management.checkImport')}
        </button>
      )}
      <p role="status">{tools.message}</p>
    </div>
  );
}
