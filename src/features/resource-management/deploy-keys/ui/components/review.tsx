import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { DeployKeysVM } from '../../model/vm';
import { KeyBranches } from './branches';
import { type Identity, KeyIdentity } from './identity';

export function KeyReview() {
  const model = useViewModel(DeployKeysVM);
  return (
    <Show when={model.review} keyed>
      {(change) => {
        const before = model.selected;
        const entry: Identity =
          change.kind === 'enable'
            ? { ...change.previous, write: false }
            : change.kind === 'remove'
              ? before!
              : change.kind === 'edit'
                ? { ...before!, title: change.title, write: change.write }
                : { ...change, algorithm: change.key.split(' ')[0] };
        return (
          <>
            {change.kind === 'enable' && (
              <p class="gh-hint">
                {t('deployKeys.owner')} · <bdi>{change.source.fullPath}</bdi>
              </p>
            )}
            <div class="deploy-summary" data-key-summary tabindex="-1">
              {before && change.kind === 'edit' && (
                <del class="gh-hint">
                  <bdi>{before.title}</bdi> ·{' '}
                  {t(before.write ? 'deployKeys.write' : 'deployKeys.read')}
                </del>
              )}
              <KeyIdentity entry={entry} />
              {entry.id && <KeyBranches id={entry.id} />}
            </div>
            <p>
              {t(
                change.kind === 'remove'
                  ? 'deployKeys.revokeHint'
                  : 'deployKeys.accessHint',
              )}
            </p>
            {change.kind === 'edit' && (
              <p class="gh-hint">{t('deployKeys.sharedHint')}</p>
            )}
            {change.kind === 'add' && (
              <p class="gh-hint">{t('deployKeys.existingHint')}</p>
            )}
            {change.kind !== 'remove' && entry.write && (
              <p class="font-medium">{t('deployKeys.pushHint')}</p>
            )}
            <Show when={model.needsPath}>
              <label class="gh-field">
                {t('management.confirm', { path: model.scope.fullPath })}
                <input
                  class="gh-input"
                  dir="ltr"
                  required
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck={false}
                  name="key-confirm"
                  value={model.confirmation}
                  onInput={(event) => {
                    model.confirmation = event.currentTarget.value;
                  }}
                />
              </label>
            </Show>
          </>
        );
      }}
    </Show>
  );
}
