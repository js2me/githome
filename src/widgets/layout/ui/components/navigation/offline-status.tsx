import { CloudSlash } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';
import type { LayoutVM } from '../../../model/vm';

export const OfflineStatus = observer(({ model }: { model: LayoutVM }) => {
  const { stores, offline } = model.globals;
  const account = stores.settings.activeForgeItem;
  const online = isOnline();
  if (online && (!account || !offline?.hasFailedReads(account))) return null;
  const description = t(online ? 'connection.retrying' : 'connection.offline');
  return (
    <span
      role="status"
      title={description}
      className="inline-flex items-center gap-1 rounded-md bg-canvas-muted px-1.5 py-1 text-fg-muted text-xs"
    >
      <CloudSlash className="size-4" aria-hidden />
      <span className="max-sm:sr-only">
        {t(online ? 'connection.interrupted' : 'connection.noNetwork')}
      </span>
      <span className="sr-only">{description}</span>
    </span>
  );
});
