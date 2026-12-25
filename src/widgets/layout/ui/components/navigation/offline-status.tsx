import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import { CloudSlash } from '@/shared/lib/solid/icons';
import { LayoutVM } from '../../../model/vm';
export const OfflineStatus = () => {
  const model = useViewModel(LayoutVM);

  const interrupted = () => {
    const account = model.globals.stores.settings.activeForgeItem;
    return account && model.globals.offline?.hasFailedReads(account);
  };
  const description = () =>
    t(isOnline() ? 'connection.retrying' : 'connection.offline');
  return (
    <>
      {(!isOnline() || interrupted()) && (
        <span
          role="status"
          title={description()}
          class="inline-flex items-center gap-1 rounded-md bg-canvas-muted px-1.5 py-1 text-fg-muted text-xs"
        >
          <CloudSlash className="size-4" aria-hidden="true" />
          <span class="max-sm:sr-only">
            {t(isOnline() ? 'connection.interrupted' : 'connection.noNetwork')}
          </span>
          <span class="sr-only">{description()}</span>
        </span>
      )}
    </>
  );
};
