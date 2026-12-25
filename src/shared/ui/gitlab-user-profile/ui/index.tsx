import { withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { UserProfileVM } from '../model/vm';
import { UserCard } from './components/user-card';
export const GitlabUserProfile = withPropsViewModel(
  UserProfileVM,
  ({ model }) => {
    const error = () =>
      !model.payload.connection
        ? t('users.accountUnavailable')
        : !model.payload.target || model.profile.data === null
          ? t('users.notFound')
          : model.profile.isError
            ? t('users.loadError')
            : undefined;
    const content = () =>
      model.profile.isError ? (
        <div class="flex flex-wrap items-center gap-3">
          {error()}
          <button
            type="button"
            class="glass-control rounded-md px-3 py-1.5 text-sm"
            onClick={model.retry}
          >
            {t('common.retry')}
          </button>
        </div>
      ) : (
        (error() ?? t('common.loading'))
      );

    return (
      <Show
        when={model.payload.connection && model.profile.data}
        fallback={
          model.payload.compact ? (
            <div role={error() ? 'alert' : 'status'}>{content()}</div>
          ) : (
            <StatusMessage error={Boolean(error())}>{content()}</StatusMessage>
          )
        }
      >
        {(user) => (
          <UserCard
            user={user()}
            compact={model.payload.compact}
            connection={model.payload.connection!}
          />
        )}
      </Show>
    );
  },
);
