import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import { Persons, TrashBin } from '@/shared/lib/solid/icons';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { roleName } from '../../model/team';
import { TeamPanelVM } from '../../model/team-panel';

export function SharedGroups() {
  const model = useViewModel(TeamPanelVM);
  const editable = () => model.sharing?.access === 50;
  return (
    <div data-team-groups>
      {model.sharingError ? (
        <StatusMessage error>{t('teamLinks.loadFailed')}</StatusMessage>
      ) : !model.sharing ? (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      ) : !model.visibleGroups.length ? (
        <StatusMessage>
          {t(model.query.trim() ? 'teamLinks.noGroups' : 'teamLinks.empty')}
        </StatusMessage>
      ) : (
        <div class="glass-panel rounded-xl">
          <table class="team-table team-shares w-full border-collapse text-left text-sm">
            <thead class="border-border-default border-b text-fg-muted text-xs">
              <tr>
                <th scope="col">{t('home.groups')}</th>
                <th scope="col">{t('teamLinks.maximum')}</th>
                <th scope="col">{t('team.expiration')}</th>
                {editable() && (
                  <th scope="col">
                    <span class="sr-only">{t('team.actions')}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody class="divide-y divide-border-default">
              <For each={model.visibleGroups}>
                {(group) => (
                  <tr data-shared-group={group.id}>
                    <td class="team-account">
                      <div class="flex min-w-0 items-center gap-2.5">
                        <span class="grid size-8 shrink-0 place-items-center rounded-md bg-canvas-muted text-fg-muted">
                          <Persons aria-hidden="true" />
                        </span>
                        <div class="min-w-0">
                          <div class="font-semibold">{group.name}</div>
                          <div class="text-fg-muted text-xs">
                            {group.path} · #{group.id}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td class="team-role">
                      <span class="inline-block rounded-md bg-canvas-muted px-2 py-1 font-medium text-xs">
                        {roleName(group.level)}
                        {group.custom ? ` · #${group.custom}` : ''}
                      </span>
                    </td>
                    <td class="team-expiration text-fg-muted">
                      {group.expires ? (
                        <>
                          <span>{t('team.expiration')} · </span>
                          <time dateTime={group.expires}>
                            {new Date(group.expires).toLocaleDateString(
                              getLocale(),
                              { dateStyle: 'medium', timeZone: 'UTC' },
                            )}
                          </time>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    {editable() && (
                      <td class="team-actions">
                        <button
                          class="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon gh-btn-danger"
                          type="button"
                          onClick={() => model.share(group)}
                          aria-label={t('teamLinks.revokeFor', {
                            name: group.path,
                          })}
                          title={t('teamLinks.revoke')}
                        >
                          <TrashBin aria-hidden="true" />
                        </button>
                      </td>
                    )}
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
