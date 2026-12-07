import { ArrowUpRightFromSquare } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { CopyButton } from '@/shared/ui/copy-button/ui';

const actionClass =
  'glass-control inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-xs';

export const ProfileActions = observer(function ProfileActions({
  username,
  profileHref,
}: {
  username: string;
  profileHref?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2 border-[var(--glass-border)] border-t pt-3">
      {profileHref && (
        <a
          href={profileHref}
          target="_blank"
          rel="noopener noreferrer"
          className={actionClass}
        >
          <ArrowUpRightFromSquare className="size-3.5" aria-hidden />
          {t('users.openInGitLab')}
        </a>
      )}
      <CopyButton
        value={`@${username}`}
        label={t('users.copyMention')}
        className={actionClass}
      />
      {profileHref && (
        <CopyButton
          value={profileHref}
          label={t('common.copyLink')}
          className={actionClass}
        />
      )}
    </div>
  );
});
