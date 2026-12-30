import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowDown } from '@/shared/lib/solid/icons';
import { ForksVM } from '../../model/vm';

export function ForkReview() {
  const model = useViewModel(ForksVM);
  const self = () => model.report?.targetSelf;
  const source = () =>
    model.candidate?.fullPath || model.report?.source?.fullPath;
  return (
    <div class="grid min-w-0 gap-4">
      <Show
        when={model.panel === 'link' && !model.candidate}
        fallback={
          <>
            <div class="grid min-w-0 gap-1.5 rounded-lg bg-canvas-muted p-3 text-[13px]">
              <span class="gh-hint">{t('forks.upstream')}</span>
              <strong class="font-semibold">{source()}</strong>
              <Show when={model.candidate}>
                {(candidate) => (
                  <span class="gh-hint">
                    #{candidate().id} ·{' '}
                    {t(
                      candidate().visibility === 'public'
                        ? 'group.visibilityPublic'
                        : candidate().visibility === 'internal'
                          ? 'group.visibilityInternal'
                          : 'group.visibilityPrivate',
                    )}
                  </span>
                )}
              </Show>
              {model.panel === 'sync' && (
                <code title={model.report?.comparison?.sourceSha}>
                  {model.report?.comparison?.sourceBranch} ·{' '}
                  {model.report?.comparison?.sourceSha.slice(0, 10)}
                </code>
              )}
              <ArrowDown className="size-4 text-fg-muted" aria-hidden="true" />
              <strong class="font-semibold">{model.scope.fullPath}</strong>
              {model.panel === 'sync' && (
                <code title={model.report?.comparison?.targetSha}>
                  {model.branch} ·{' '}
                  {model.report?.comparison?.targetSha.slice(0, 10)}
                </code>
              )}
            </div>
            {model.panel === 'sync' && (
              <>
                <p>
                  {t(
                    model.report?.comparison?.ahead
                      ? 'forks.merge'
                      : 'forks.fastForward',
                  )}
                </p>
                <p class="gh-hint">{t('forks.syncWarning')}</p>
              </>
            )}
            {model.panel === 'default' && (
              <>
                <p>
                  {t('forks.targetChange', {
                    before: self() ? model.scope.fullPath : source(),
                    after: self() ? source() : model.scope.fullPath,
                  })}
                </p>
                <p class="gh-hint">{t('forks.defaultHint')}</p>
              </>
            )}
            {(model.panel === 'link' || model.panel === 'detach') && (
              <>
                <p classList={{ 'text-danger-fg': model.panel === 'detach' }}>
                  {t(
                    model.panel === 'link'
                      ? 'forks.linkWarning'
                      : 'forks.detachWarning',
                  )}
                </p>
                <label class="gh-field">
                  {t('forks.confirm', { path: model.scope.fullPath })}
                  <input
                    class="gh-input"
                    required
                    name="fork-confirm"
                    autocomplete="off"
                    spellcheck={false}
                    autocapitalize="off"
                    value={model.confirmation}
                    onInput={(event) =>
                      model.confirm(event.currentTarget.value)
                    }
                  />
                </label>
              </>
            )}
          </>
        }
      >
        <label class="gh-field">
          {t('forks.path')}
          <input
            class="gh-input"
            required
            name="fork-source"
            placeholder="team/project"
            autocomplete="off"
            spellcheck={false}
            autocapitalize="off"
            value={model.input}
            onInput={(event) => model.setInput(event.currentTarget.value)}
          />
          <span class="gh-hint">{t('forks.linkHint')}</span>
        </label>
      </Show>
    </div>
  );
}
