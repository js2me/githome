import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, ChartColumn } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { Link } from '@/shared/ui/route-link/ui';

const actionClass =
  'glass-control inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-xs';
export const ProfileActions = function ProfileActions(_props: {
  username: string;
  profileHref?: string;
  analyticsHref?: string;
}) {
  return (
    <div class="flex flex-wrap gap-2 border-[var(--glass-border)] border-t pt-3">
      {_props.analyticsHref && (
        <Link href={_props.analyticsHref} className={actionClass}>
          <ChartColumn className="size-3.5" aria-hidden="true" />
          {t('analytics.analytics')}
        </Link>
      )}
      {_props.profileHref && (
        <a
          href={_props.profileHref}
          target="_blank"
          rel="noopener noreferrer"
          class={actionClass}
        >
          <ArrowUpRightFromSquare className="size-3.5" aria-hidden="true" />
          {t('users.openInGitLab')}
        </a>
      )}
      <CopyButton
        value={`@${_props.username}`}
        label={t('users.copyMention')}
        className={actionClass}
      />
      {_props.profileHref && (
        <CopyButton
          value={_props.profileHref}
          label={t('common.copyLink')}
          className={actionClass}
        />
      )}
    </div>
  );
};
