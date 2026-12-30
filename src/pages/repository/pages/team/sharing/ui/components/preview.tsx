import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { roleName } from '../../../model/team';
import { SharingDialogVM } from '../../model/vm';

export function ImportPreview() {
  const model = useViewModel(SharingDialogVM);
  return (
    <Show
      when={model.result}
      keyed
      fallback={
        <Show
          when={model.preview}
          keyed
          fallback={!model.error && <p role="status">{t('common.loading')}</p>}
        >
          {(preview) =>
            preview.members.length ? (
              <div class="grid min-w-0 gap-2" data-team-preview>
                <p class="font-semibold">
                  {t('teamLinks.review', { count: preview.members.length })}
                </p>
                <p class="gh-hint">
                  {t('teamLinks.cap', { role: roleName(preview.access) })}
                </p>
                <ul class="max-h-52 divide-y divide-border-default overflow-y-auto rounded-lg border border-border-default text-xs">
                  <For each={preview.members}>
                    {(member) => (
                      <li class="flex min-w-0 flex-wrap items-baseline justify-between gap-1 px-3 py-2">
                        <span class="font-medium">{member.name}</span>
                        <span class="text-fg-muted">
                          {roleName(member.level)}
                          {member.custom ? ` · #${member.custom}` : ''}
                          {member.expires && ` · ${member.expires}`}
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
                {preview.members.some((item) => item.level === 50) && (
                  <p role="status" class="gh-error">
                    {t('team.ownerAccess')}
                  </p>
                )}
              </div>
            ) : (
              <p role="status">{t('teamLinks.noNew')}</p>
            )
          }
        </Show>
      }
    >
      {(result) => (
        <div class="grid min-w-0 gap-2" role="alert" data-team-partial>
          <p class="gh-error">
            {t('teamLinks.failed', {
              failed: result.failures.length,
              total: result.total,
            })}
          </p>
          <ul class="grid min-w-0 gap-1">
            <For each={result.failures}>
              {(item) => (
                <li>
                  <b>@{item.name}</b> · {item.reason}
                </li>
              )}
            </For>
          </ul>
        </div>
      )}
    </Show>
  );
}
