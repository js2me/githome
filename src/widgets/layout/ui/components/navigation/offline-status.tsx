import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import { derived } from '@/shared/lib/solid/dom';
import { CloudSlash } from '@/shared/lib/solid/icons';
import type { LayoutVM } from '../../../model/vm';
export const OfflineStatus = ({ model }: { model: LayoutVM }) => {
  const account = derived(() => model.globals.stores.settings.activeForgeItem);
  const online = derived(() => isOnline());
  return (
    <>
      {(() => {
        if (
          online.value &&
          (!account.value ||
            !model.globals.offline?.hasFailedReads(account.value))
        )
          return null;
        const description = t(
          online.value ? 'connection.retrying' : 'connection.offline',
        );
        return (
          <span
            role="status"
            title={description}
            class="inline-flex items-center gap-1 rounded-md bg-canvas-muted px-1.5 py-1 text-fg-muted text-xs"
          >
            <CloudSlash className="size-4" aria-hidden="true" />
            <span class="max-sm:sr-only">
              {t(
                online.value
                  ? 'connection.interrupted'
                  : 'connection.noNetwork',
              )}
            </span>
            <span class="sr-only">{description}</span>
          </span>
        );
      })()}
    </>
  );
};
