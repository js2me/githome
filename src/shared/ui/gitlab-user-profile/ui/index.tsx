import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { UserProfileVM } from '../model/vm';
import { UserCard } from './components/user-card';

export const GitlabUserProfile = withPropsViewModel(
  UserProfileVM,
  ({ model }) => {
    const { connection, target, compact } = model.payload;
    const { profile } = model;
    if (connection && profile.data)
      return (
        <UserCard
          user={profile.data}
          compact={compact}
          connection={connection}
        />
      );

    const error = !connection
      ? t('users.accountUnavailable')
      : !target || profile.data === null
        ? t('users.notFound')
        : profile.isError
          ? t('users.loadError')
          : undefined;
    const content = profile.isError ? (
      <div className="flex flex-wrap items-center gap-3">
        {error}
        <button
          type="button"
          className="glass-control rounded-md px-3 py-1.5 text-sm"
          onClick={model.retry}
        >
          {t('common.retry')}
        </button>
      </div>
    ) : (
      (error ?? t('common.loading'))
    );

    return compact ? (
      <div role={error ? 'alert' : 'status'}>{content}</div>
    ) : (
      <StatusMessage error={Boolean(error)}>{content}</StatusMessage>
    );
  },
);
