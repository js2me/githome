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
export const TeamTable = (_props: {
  scope: TeamScope;
  entries: TeamEntry[];
  access: number;
  onEdit: (entry: EditableEntry) => void;
  onRemove: (entry: EditableEntry) => void;
}) => {
  return (
    <div class="glass-panel overflow-x-auto rounded-xl">
      <table class="w-full border-collapse text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
        <thead class="border-border-default border-b text-fg-muted">
          <tr>
            <th scope="col">{t('team.account')}</th>
            <th scope="col">{t('team.source')}</th>
            <th scope="col">{t('team.role')}</th>
            <th scope="col">{t('team.expiration')}</th>
            {_props.access >= 40 && (
              <th scope="col">
                <span class="sr-only">{t('team.actions')}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody class="divide-y divide-border-default">
          {_props.entries.map((entry) => {
            const editable = editableEntry(entry, _props.access);
            const name = entryName(entry);
            const { access_level, expires_at } = entryAccess(entry);
            const date = memberDate(expires_at);
            const group =
              entry.kind === 'indirect' ? entry.source?.group : null;
            const base = normalizeGitlabBaseUrl(
              _props.scope.connection.gitlabUrl,
            );
            const member = entry.kind !== 'invitation' ? entry.member : null;
            return (
              <tr>
                <td>
                  <div class="flex min-w-36 items-center gap-2.5">
                    <GitlabAvatar
                      connection={_props.scope.connection}
                      avatarUrl={member?.avatar_url}
                      name={name}
                      className="size-8 shrink-0 rounded-full object-cover"
                    />
                    {member ? (
                      <div>
                        <GitlabUserPopover
                          className="font-semibold"
                          user={member}
                          connection={_props.scope.connection}
                        >
                          {name}
                        </GitlabUserPopover>
                        <div class="text-fg-muted">@{member.username}</div>
                      </div>
                    ) : (
                      <span class="font-semibold">{name}</span>
                    )}
                  </div>
                </td>
                <td class="text-fg-muted">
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
                <td>
                  <span class="glass-control whitespace-nowrap rounded-md px-2 py-1">
                    {roleName(access_level)}
                  </span>
                </td>
                <td class="whitespace-nowrap text-fg-muted">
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
                {_props.access >= 40 && (
                  <td>
                    {editable && (
                      <div class="flex justify-end gap-2">
                        <button
                          aria-label={t('team.editNamed', {
                            name,
                          })}
                          type="button"
                          class="glass-control rounded-md p-2"
                          onClick={() => _props.onEdit(editable)}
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
                          class="glass-control rounded-md p-2 text-red-600 dark:text-red-400"
                          onClick={() => _props.onRemove(editable)}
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
