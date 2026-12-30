import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { coverage, signature } from '../../model/draft';
import { StatusServicesVM } from '../../model/vm';

export function ServiceReview() {
  const model = useViewModel(StatusServicesVM);
  const next = model.review!;
  const previous = model.draft?.initial;
  const replace =
    previous && previous.endpoint.revision !== next.endpoint.revision;
  return (
    <>
      <dl class="grid min-w-0 gap-2.5 rounded-lg bg-canvas-muted p-3">
        <div class="grid min-w-0 gap-1">
          <dt class="gh-hint">{t('statusServices.name')}</dt>
          <dd class="font-medium">
            {previous && previous.name !== next.name && (
              <>
                <del class="text-fg-muted">
                  <bdi>{previous.name}</bdi>
                </del>{' '}
              </>
            )}
            <bdi>{next.name}</bdi>
          </dd>
        </div>
        <div class="grid min-w-0 gap-1">
          <dt class="gh-hint">
            {t(replace ? 'statusServices.newOrigin' : 'statusServices.origin')}
          </dt>
          <dd class="font-mono text-[13px]">
            {replace && previous.endpoint.origin !== next.endpoint.origin && (
              <>
                <del class="text-fg-muted">{previous.endpoint.origin}</del>{' '}
              </>
            )}
            {next.endpoint.origin}
          </dd>
        </div>
        <div class="grid min-w-0 gap-1">
          <dt class="gh-hint">{t('approvalDefaults.scope')}</dt>
          <dd>
            {previous &&
              coverage(previous.branches) !== coverage(next.branches) && (
                <>
                  <del class="text-fg-muted">
                    <bdi>{coverage(previous.branches)}</bdi>
                  </del>{' '}
                </>
              )}
            <bdi>{coverage(next.branches)}</bdi>
          </dd>
        </div>
        <div>
          <dt class="sr-only">HMAC</dt>
          <dd class="text-[13px]">{signature(next.hmac)}</dd>
        </div>
      </dl>
      <p class="gh-hint">{t('statusServices.effect')}</p>
      <label class="resource-check">
        <input
          type="checkbox"
          name="trust-service"
          required
          checked={model.confirmed}
          onChange={(event) =>
            model.approve('confirmed', event.currentTarget.checked)
          }
        />
        <span>
          {t('statusServices.trust', { origin: next.endpoint.origin })}
        </span>
      </label>
      <Show when={!next.endpoint.secure}>
        <label class="resource-check gh-error">
          <input
            type="checkbox"
            name="allow-http"
            required
            checked={model.allowHttp}
            onChange={(event) =>
              model.approve('allowHttp', event.currentTarget.checked)
            }
          />
          {t('statusServices.http')}
        </label>
      </Show>
    </>
  );
}
