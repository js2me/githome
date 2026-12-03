import { withViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { UserPageVM } from '../model/vm';
import { UserCard } from './components/user-card';

export const UserPage = withViewModel(UserPageVM, ({ model }) => {
  const { profile, connection, target } = model;
  if (!connection)
    return <StatusMessage error>{t('users.accountUnavailable')}</StatusMessage>;
  if (!target || profile.data === null)
    return <StatusMessage error>{t('users.notFound')}</StatusMessage>;
  if (profile.isError)
    return (
      <StatusMessage error>
        <div className="flex flex-wrap items-center gap-3">
          {t('users.loadError')}
          <button
            type="button"
            className="glass-control rounded-md px-3 py-1.5 text-sm"
            onClick={model.retry}
          >
            {t('common.retry')}
          </button>
        </div>
      </StatusMessage>
    );
  return profile.data ? (
    <UserCard user={profile.data} />
  ) : (
    <StatusMessage>{t('common.loading')}</StatusMessage>
  );
});
