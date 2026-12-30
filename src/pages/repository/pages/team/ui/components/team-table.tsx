import { normalizeGitlabBaseUrl } from '@/shared/api/gitlab/client';
import { getLocale, t } from '@/shared/lib/i18n';
import { Pencil, TrashBin } from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import {
  type EditableEntry,
  editableEntry,
  entryAccess,
  entryName,
  memberDate,
  roleName,
  type TeamEntry,
  type TeamScope,
} from '../../model/team';
export const TeamTable = (props: {
  scope: TeamScope;
  entries: TeamEntry[];
  access: number;
  onEdit: (entry: EditableEntry) => void;
  onRemove: (entry: EditableEntry) => void;
}) => {
  return (
    <div class="glass-panel rounded-xl">
      <table class="team-table w-full border-collapse text-left text-sm">
        <thead class="border-border-default border-b text-fg-muted text-xs">
          <tr>
            <th scope="col">{t('team.account')}</th>
            <th scope="col">{t('team.source')}</th>
            <th scope="col">{t('team.role')}</th>
            <th scope="col">{t('team.expiration')}</th>
            {props.access >= 40 && (
              <th scope="col">
                <span class="sr-only">{t('team.actions')}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody class="divide-y divide-border-default">
          {props.entries.map((entry) => {
            const editable = editableEntry(entry, props.access);
            const name = entryName(entry);
            const { access_level, expires_at } = entryAccess(entry);
            const date = memberDate(expires_at);
            const group =
              entry.kind === 'indirect' ? entry.source?.group : null;
            const base = normalizeGitlabBaseUrl(
              props.scope.connection.gitlabUrl,
            );
            const member = entry.kind !== 'invitation' ? entry.member : null;
            return (
              <tr>
                <td class="team-account">
                  <div class="flex min-w-0 items-center gap-2.5">
                    <GitlabAvatar
                      connection={props.scope.connection}
                      avatarUrl={member?.avatar_url}
                      name={name}
                      className="size-8 shrink-0 rounded-full object-cover"
                    />
                    {member ? (
                      <div class="min-w-0">
                        <GitlabUserPopover
                          className="max-w-full font-semibold"
                          user={member}
                          connection={props.scope.connection}
                        >
                          {name}
                        </GitlabUserPopover>
                        <div class="text-fg-muted text-xs">
                          @{member.username}
                        </div>
                      </div>
                    ) : (
                      <span class="font-semibold">{name}</span>
                    )}
                  </div>
                </td>
                <td class="team-source text-fg-muted">
                  {group ? (
                    <a
                      href={`${base}/${group.fullPath.split('/').map(encodeURIComponent).join('/')}`}
                      target="_blank"
                      rel="noreferrer"
                      class="hover:underline"
                    >
                      {group.fullName}
                    </a>
                  ) : (
                    t(
                      entry.kind === 'direct'
                        ? 'team.direct'
                        : entry.kind === 'indirect'
                          ? 'team.indirect'
                          : 'team.invited',
                    )
                  )}
                </td>
                <td class="team-role">
                  <span class="inline-block rounded-md bg-canvas-muted px-2 py-1 font-medium text-xs">
                    {roleName(access_level)}
                  </span>
                </td>
                <td class="team-expiration text-fg-muted">
                  {date && <span>{t('team.expiration')} · </span>}
                  {date ? (
                    <time dateTime={date}>
                      {new Date(`${date}T00:00:00Z`).toLocaleDateString(
                        getLocale(),
                        {
                          dateStyle: 'medium',
                          timeZone: 'UTC',
                        },
                      )}
                    </time>
                  ) : (
                    '—'
                  )}
                </td>
                {props.access >= 40 && (
                  <td class="team-actions">
                    {editable && (
                      <div class="flex justify-end gap-1">
                        <button
                          aria-label={t('team.editNamed', {
                            name,
                          })}
                          type="button"
                          class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
                          onClick={() => props.onEdit(editable)}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </button>
                        <button
                          aria-label={t(
                            editable.kind === 'direct'
                              ? 'team.removeNamed'
                              : 'team.revokeNamed',
                            {
                              name,
                            },
                          )}
                          type="button"
                          class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet gh-btn-danger"
                          onClick={() => props.onRemove(editable)}
                        >
                          <TrashBin className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
