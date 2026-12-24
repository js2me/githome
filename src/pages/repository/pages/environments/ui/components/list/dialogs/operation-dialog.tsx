import { t } from '@/shared/lib/i18n';
import { derived, type ElementEvent } from '@/shared/lib/solid/dom';
import { GlassDialog } from '@/shared/ui/glass-dialog/ui';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { CopyControl } from '@/widgets/request-review/ui/components/header/copy-control';
import type {
  EnvironmentOperation,
  EnvironmentsPageVM,
} from '../../../../model/list/environments-page';
import { environmentButton, environmentInput, environmentLink } from '../style';

const yaml = `deploy_review:
  stage: deploy
  script:
    - echo "Add your deployment script here"
  environment:
    name: review/$CI_COMMIT_REF_NAME
    url: https://$CI_ENVIRONMENT_SLUG.example.com
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"`;
const title = {
  create: 'environments.new',
  cleanup: 'environments.cleanup',
  review: 'environments.reviewApps',
  stop: 'environments.stopTitle',
  force: 'environments.forceStop',
  remove: 'environments.delete',
  play: 'environments.deploy',
  retry: 'environments.redeploy',
  pin: 'environments.preventStop',
} as const;
const descriptions = {
  stop: 'environments.confirmStop',
  force: 'environments.confirmForce',
  remove: 'environments.confirmDelete',
  play: 'environments.confirmDeploy',
  retry: 'environments.confirmRetry',
  pin: 'environments.confirmPin',
} as const;
const day = 24 * 60 * 60 * 1000;
const dateValue = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};
export const OperationDialog = (_props: {
  model: EnvironmentsPageVM;
  operation: EnvironmentOperation;
}) => {
  const model = _props.model;
  async function submit(event: ElementEvent<Event, HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(
      [...new FormData(event.currentTarget)].flatMap(([key, val]) =>
        typeof val === 'string' && val.trim() ? [[key, val.trim()]] : [],
      ),
    );
    if (_props.operation.kind === 'cleanup' && body.before) {
      body.before = new Date(`${body.before}T00:00:00`).toISOString();
    }
    if (await model.run(_props.operation, body)) model.closeDialog();
  }
  const label = derived(() => t(title[_props.operation.kind]));
  const destructive = derived(
    () =>
      _props.operation.kind === 'stop' ||
      _props.operation.kind === 'force' ||
      _props.operation.kind === 'remove' ||
      _props.operation.kind === 'cleanup',
  );
  return (
    <GlassDialog
      ref={model.attachDialog}
      aria-labelledby="environment-operation-title"
      className="w-[min(94vw,38rem)] p-5 shadow-xl"
      onClose={model.clearOperation}
      closeOnBackdrop={!model.pending}
      onCancel={(event) => {
        if (model.pending) event.preventDefault();
      }}
    >
      <h2 id="environment-operation-title" class="mb-4 font-semibold text-lg">
        {label.value}
      </h2>
      <form onSubmit={(event) => void submit(event)}>
        {_props.operation.kind === 'create' && (
          <div class="grid gap-3">
            <label class="grid gap-1 font-medium text-sm">
              {t('environments.name')}
              <input
                name="name"
                class={environmentInput}
                required
                maxLength={255}
              />
            </label>
            <label class="grid gap-1 font-medium text-sm">
              {t('environments.description')}
              <textarea name="description" class={environmentInput} rows={3} />
            </label>
            <label class="grid gap-1 font-medium text-sm">
              {t('environments.externalUrl')}
              <input
                type="url"
                name="external_url"
                class={environmentInput}
                pattern="https?://.*"
                placeholder="https://"
              />
            </label>
            <label class="grid gap-1 font-medium text-sm">
              {t('environments.tier')}
              <select value="" name="tier" class={environmentInput}>
                <option value="">{t('environments.inferTier')}</option>
                {[
                  'production',
                  'staging',
                  'testing',
                  'development',
                  'other',
                ].map((tier) => (
                  <option>{tier}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        {_props.operation.kind === 'cleanup' && (
          <div class="grid gap-3 text-sm">
            <p>{t('environments.cleanupDescription')}</p>
            <label class="grid gap-1 font-medium">
              {t('environments.stopBefore')}
              <input
                class={environmentInput}
                name="before"
                type="date"
                required
                max={dateValue(new Date(Date.now() - 7 * day))}
              />
            </label>
          </div>
        )}
        {_props.operation.kind === 'review' && (
          <div class="grid gap-3 text-sm">
            <p>{t('environments.reviewIntro')}</p>
            <ol class="list-decimal space-y-1 ps-5">
              <li>{t('environments.reviewStepOne')}</li>
              <li>{t('environments.reviewStepTwo')}</li>
              <li>{t('environments.reviewStepThree')}</li>
            </ol>
            <div class="relative">
              <pre class="glass-panel overflow-auto rounded-lg p-3 pe-10 text-xs">
                {yaml}
              </pre>
              <div class="absolute end-2 top-2">
                <CopyControl
                  value={yaml}
                  label={t('environments.copyYaml')}
                  iconOnly
                />
              </div>
            </div>
            <div class="flex flex-wrap gap-4">
              <a
                class={environmentLink}
                href="https://docs.gitlab.com/ci/review_apps/#configure-review-apps"
                target="_blank"
                rel="noreferrer"
              >
                {t('environments.readDocs')}
              </a>
              <a
                class={environmentLink}
                href="https://docs.gitlab.com/ci/review_apps/#example-implementations"
                target="_blank"
                rel="noreferrer"
              >
                {t('environments.examples')}
              </a>
            </div>
          </div>
        )}
        {'environment' in _props.operation && (
          <p>
            {t(descriptions[_props.operation.kind], {
              name: _props.operation.environment.name,
              job:
                'jobName' in _props.operation ? _props.operation.jobName : '',
            })}
          </p>
        )}
        {model.error && (
          <StatusMessage className="mt-3" error>
            {model.error}
          </StatusMessage>
        )}
        <div class="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={model.pending}
            class={environmentButton}
            onClick={model.closeDialog}
          >
            {t(
              _props.operation.kind === 'review'
                ? 'environments.close'
                : 'common.cancel',
            )}
          </button>
          {_props.operation.kind !== 'review' && (
            <button
              type="submit"
              disabled={model.pending}
              class={`min-h-8 rounded-lg px-3 py-1.5 font-medium text-sm ${destructive.value ? 'bg-[#c91c00] text-white hover:bg-[#a91800]' : 'environments-primary'}`}
            >
              {model.pending
                ? t('common.loading')
                : _props.operation.kind === 'create'
                  ? t('common.save')
                  : _props.operation.kind === 'cleanup'
                    ? t('environments.clean')
                    : label.value}
            </button>
          )}
        </div>
      </form>
    </GlassDialog>
  );
};
