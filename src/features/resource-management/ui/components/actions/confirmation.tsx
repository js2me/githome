import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { TriangleExclamation } from '@/shared/lib/solid/icons';
import { ResourceVM } from '../../../model/vm';

export function Confirmation() {
  const model = useViewModel(ResourceVM);
  return (
    <>
      <div class="resource-warning">
        <TriangleExclamation aria-hidden="true" className="mt-0.5 shrink-0" />
        <p>
          {t(
            model.action === 'purge'
              ? 'management.purgeHint'
              : model.action === 'delete'
                ? model.resource?.kind === 'groups'
                  ? 'management.warning'
                  : 'management.projectWarning'
                : 'management.affectsChildren',
          )}
        </p>
      </div>
      <label class="gh-field">
        <span>
          {t('management.confirmPath')}{' '}
          <code class="mt-1 block select-all break-all font-semibold">
            {model.resource?.fullPath}
          </code>
        </span>
        <input
          required
          autocomplete="off"
          class="gh-input font-mono"
          spellcheck={false}
          autocapitalize="off"
          value={model.confirmation}
          onInput={(event) => model.confirm(event.currentTarget.value)}
        />
      </label>
      {model.action === 'purge' && (
        <label class="resource-check">
          <input
            type="checkbox"
            name="purgeAcknowledged"
            required
            checked={model.purgeAcknowledged}
            onChange={(event) =>
              model.acknowledgePurge(event.currentTarget.checked)
            }
          />
          {t('management.purgeAcknowledged')}
        </label>
      )}
    </>
  );
}
