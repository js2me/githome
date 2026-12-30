import { useViewModel } from 'mobx-view-model-solid';
import { Match, Switch } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ShieldCheck, TriangleExclamation } from '@/shared/lib/solid/icons';
import { ProjectResourcePageVM } from '../../../model/vm';

export function Signature() {
  const { signature } = useViewModel(ProjectResourcePageVM).commitInfo;
  return (
    <Switch>
      <Match
        when={
          signature.error ||
          (signature.data && !signature.data.verification_status)
        }
      >
        <button
          type="button"
          class="hover:underline"
          onClick={() => void signature.refetch()}
        >
          {t('commits.signatureUnavailable')} · {t('common.retry')}
        </button>
      </Match>
      <Match when={signature.data === null}>
        <span data-signature="unsigned">{t('commits.unsigned')}</span>
      </Match>
      <Match when={signature.data} keyed>
        {(value) => {
          const verified = value.verification_status === 'verified';
          const detail = [
            value.verification_status,
            value.gpg_key_primary_keyid,
            value.gpg_key_user_email,
            value.key?.title,
            value.x509_certificate?.subject,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <span
              class={verified ? 'text-success-fg' : 'text-fg-muted'}
              data-signature={value.verification_status}
              title={detail}
            >
              {verified ? (
                <ShieldCheck aria-hidden="true" />
              ) : (
                <TriangleExclamation aria-hidden="true" />
              )}
              <span>
                {value.signature_type} ·{' '}
                {t(verified ? 'commits.verified' : 'commits.unverified')}
              </span>
            </span>
          );
        }}
      </Match>
    </Switch>
  );
}
