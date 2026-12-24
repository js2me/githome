import { createMemo } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import { CloudSlash } from '@/shared/lib/solid/icons';
import type { LayoutVM } from '../../../model/vm';
export const OfflineStatus = ({ model }: { model: LayoutVM }) => {
  const online = createMemo(() => isOnline());
  return (
    <>
      {(() => {
        if (
          online() &&
          (!model.globals.stores.settings.activeForgeItem ||
            !model.globals.offline?.hasFailedReads(
              model.globals.stores.settings.activeForgeItem,
            ))
        )
          return null;
        const description = t(
          online() ? 'connection.retrying' : 'connection.offline',
        );
        return (
          <span
            role="status"
            title={description}
            class="inline-flex items-center gap-1 rounded-md bg-canvas-muted px-1.5 py-1 text-fg-muted text-xs"
          >
            <CloudSlash className="size-4" aria-hidden="true" />
            <span class="max-sm:sr-only">
              {t(online() ? 'connection.interrupted' : 'connection.noNetwork')}
            </span>
            <span class="sr-only">{description}</span>
          </span>
        );
      })()}
    </>
  );
};
