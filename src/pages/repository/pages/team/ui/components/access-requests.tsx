import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { mayApprove } from '@/shared/api/gitlab/endpoints/members/access-requests';
import { getLocale, t } from '@/shared/lib/i18n';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { TeamPanelVM } from '../../model/team-panel';

export function AccessRequests() {
  const model = useViewModel(TeamPanelVM);
  const { connection } = model.payload.scope;
  return (
    <ul class="glass-panel divide-y divide-border-default rounded-xl text-sm">
      <For
        each={model.visibleRequests}
        fallback={
          <li>
            <StatusMessage>
              {t(
                model.query.trim()
                  ? 'team.noMatchingRequests'
                  : 'team.noRequests',
              )}
            </StatusMessage>
          </li>
        }
      >
        {(request) => (
          <li
            class="flex min-w-0 flex-wrap items-center justify-between gap-3 p-3 sm:p-4"
            data-request-id={request.id}
          >
            <div class="flex min-w-0 flex-1 basis-52 items-start gap-2.5">
              <GitlabAvatar
                connection={connection}
                avatarUrl={request.avatar_url}
                name={request.name}
                className="size-8 shrink-0 rounded-full object-cover"
              />
              <div class="wrap-anywhere min-w-0">
                <GitlabUserPopover
                  className="max-w-full text-left font-semibold"
                  user={request}
                  connection={connection}
                >
                  {request.name}
                </GitlabUserPopover>
                <div class="text-fg-muted">@{request.username}</div>
                <time
                  class="text-fg-muted text-xs"
                  dateTime={request.requested_at}
                >
                  {t('team.requestedAt', {
                    date: new Date(request.requested_at).toLocaleString(
                      getLocale(),
                      { dateStyle: 'medium', timeStyle: 'short' },
                    ),
                  })}
                </time>
                {!mayApprove(request) && (
                  <p class="gh-hint">{t('team.requestInactive')}</p>
                )}
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="gh-btn gh-btn-sm"
                disabled={!mayApprove(request)}
                aria-label={t('team.approveFor', {
                  name: `@${request.username}`,
                })}
                onClick={() => model.openReview(request, true)}
              >
                {t('team.approveRequest')}
              </button>
              <button
                type="button"
                class="gh-btn gh-btn-sm gh-btn-quiet text-[var(--color-danger-fg)]"
                aria-label={t('team.denyFor', { name: `@${request.username}` })}
                onClick={() => model.openReview(request, false)}
              >
                {t('team.denyRequest')}
              </button>
            </div>
          </li>
        )}
      </For>
    </ul>
  );
}
