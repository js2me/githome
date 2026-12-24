import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { UserProfileVM } from '../model/vm';
import { UserCard } from './components/user-card';
export const GitlabUserProfile = withPropsViewModel(
  UserProfileVM,
  ({ model }) => {
    return (
      <>
        {(() => {
          if (model.payload.connection && model.profile.data)
            return (
              <UserCard
                user={model.profile.data}
                compact={model.payload.compact}
                connection={model.payload.connection}
              />
            );
          const error = !model.payload.connection
            ? t('users.accountUnavailable')
            : !model.payload.target || model.profile.data === null
              ? t('users.notFound')
              : model.profile.isError
                ? t('users.loadError')
                : undefined;
          const content = model.profile.isError ? (
            <div class="flex flex-wrap items-center gap-3">
              {error}
              <button
                type="button"
                class="glass-control rounded-md px-3 py-1.5 text-sm"
                onClick={model.retry}
              >
                {t('common.retry')}
              </button>
            </div>
          ) : (
            (error ?? t('common.loading'))
          );
          return model.payload.compact ? (
            <div role={error ? 'alert' : 'status'}>{content}</div>
          ) : (
            <StatusMessage error={Boolean(error)}>{content}</StatusMessage>
          );
        })()}
      </>
    );
  },
);
