import { Show } from 'solid-js';
import {
  type DeployKey,
  isExpired,
} from '@/shared/api/gitlab/endpoints/projects/deploy-keys/contracts';
import { getLocale, t } from '@/shared/lib/i18n';
import { CopyButton } from '@/shared/ui/copy-button/ui';

export type Identity = Pick<
  DeployKey,
  'title' | 'fingerprint' | 'write' | 'expires'
> &
  Partial<Pick<DeployKey, 'id' | 'algorithm' | 'used' | 'created'>>;

function date(value: string) {
  return new Date(value).toLocaleString(getLocale(), {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function KeyIdentity(props: { entry: Identity; full?: boolean }) {
  const key = () => props.entry;
  return (
    <div class="deploy-identity">
      <div class="flex flex-wrap items-center gap-1.5">
        <bdi class="font-semibold">{key().title}</bdi>
        {key().id && <span class="text-fg-muted text-xs">#{key().id}</span>}
        <span class="deploy-grant" data-write={key().write || undefined}>
          {t(key().write ? 'deployKeys.write' : 'deployKeys.read')}
        </span>
        {isExpired(key()) && (
          <span class="gh-error">{t('deployKeys.expired')}</span>
        )}
      </div>
      <div class="flex min-w-0 items-center gap-1">
        <code class="wrap-anywhere min-w-0 text-xs" dir="ltr">
          {key().fingerprint}
        </code>
        <CopyButton
          iconOnly
          value={key().fingerprint}
          label={t('deployKeys.copy')}
          className="gh-btn gh-btn-icon gh-btn-sm gh-btn-quiet"
        />
      </div>
      <div class="flex flex-wrap gap-x-2 text-fg-muted text-xs">
        {key().algorithm && <span>{key().algorithm}</span>}
        <span>
          {key().expires
            ? `${t('deployKeys.expiry')} · ${date(key().expires!)}`
            : t('deployKeys.never')}
        </span>
      </div>
      <Show when={props.full && key().created}>
        {(created) => (
          <div class="flex flex-wrap gap-x-2 text-fg-muted text-xs">
            <span>
              {t('deployKeys.created')} · {date(created())}
            </span>
            <span>
              {key().used
                ? `${t('deployKeys.used')} · ${date(key().used!)}`
                : t('deployKeys.noUse')}
            </span>
          </div>
        )}
      </Show>
    </div>
  );
}
