import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { isOnline } from '@/shared/lib/query/connectivity';

export const OfflineStatus = observer(() => {
  if (isOnline()) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-4 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-lg bg-slate-800 px-3 py-2 text-center text-white text-xs shadow-lg"
    >
      {t('connection.offline')}
    </div>
  );
});
