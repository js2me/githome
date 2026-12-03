import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { AppSettings } from '../../../model/app-settings';

export const ReviewSettings = observer(({ model }: { model: AppSettings }) => (
  <section aria-labelledby="settings-review">
    <h3 id="settings-review" className="mb-4 font-semibold text-lg">
      {t('review.review')}
    </h3>
    <label className="glass-panel flex items-center justify-between gap-3 rounded-xl px-4 py-4">
      <span>
        <span className="block font-semibold text-sm">
          {t('settings.resolveOwnThreadsOnApproval')}
        </span>
        <span className="mt-1 block text-fg-muted text-sm">
          {t('settings.resolveOwnThreadsOnApprovalDescription')}
        </span>
      </span>
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-brand"
        checked={model.resolveOwnThreadsOnApproval}
        onChange={(event) =>
          model.setResolveOwnThreadsOnApproval(event.target.checked)
        }
      />
    </label>
  </section>
));
