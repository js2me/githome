import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { LocalChanges } from '../../model/vm';

export const LocalChangeCopyControls = observer(
  ({ model }: { model: LocalChanges }) => (
    <>
      {model.copies.length > 1 && (
        <select
          className="glass-control min-w-0 max-w-full rounded-md px-2 py-1 text-xs"
          aria-label={t('localCopies.title')}
          value={model.selectedId}
          onChange={(event) => model.selectCopy(event.target.value)}
        >
          {model.copies.map(({ checkout: { entry } }) => (
            <option key={entry.id} value={entry.id}>
              {entry.path}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="glass-control rounded-md px-2 py-1 text-xs"
        disabled={model.refreshing}
        onClick={model.refresh}
      >
        {t('localCopies.refresh')}
      </button>
    </>
  ),
);
