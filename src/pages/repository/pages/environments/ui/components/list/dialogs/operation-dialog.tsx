import { observer } from 'mobx-react-lite';
import type { FormEvent } from 'react';
import { t } from '@/shared/lib/i18n';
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

export const OperationDialog = observer(
  ({
    model,
    operation,
  }: {
    model: EnvironmentsPageVM;
    operation: EnvironmentOperation;
  }) => {
    const { kind } = operation;

    async function submit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const body = Object.fromEntries(
        [...new FormData(event.currentTarget)].flatMap(([key, val]) =>
          typeof val === 'string' && val.trim() ? [[key, val.trim()]] : [],
        ),
      );
      if (kind === 'cleanup' && body.before) {
        body.before = new Date(`${body.before}T00:00:00`).toISOString();
      }
      if (await model.run(operation, body)) model.closeDialog();
    }

    const label = t(title[kind]);
    const destructive =
      kind === 'stop' ||
      kind === 'force' ||
      kind === 'remove' ||
      kind === 'cleanup';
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
        <h2
          id="environment-operation-title"
          className="mb-4 font-semibold text-lg"
        >
          {label}
        </h2>
        <form onSubmit={(event) => void submit(event)}>
          {kind === 'create' && (
            <div className="grid gap-3">
              <label className="grid gap-1 font-medium text-sm">
                {t('environments.name')}
                <input
                  name="name"
                  className={environmentInput}
                  required
                  maxLength={255}
                />
              </label>
              <label className="grid gap-1 font-medium text-sm">
                {t('environments.description')}
                <textarea
                  name="description"
                  className={environmentInput}
                  rows={3}
                />
              </label>
              <label className="grid gap-1 font-medium text-sm">
                {t('environments.externalUrl')}
                <input
                  type="url"
                  name="external_url"
                  className={environmentInput}
                  pattern="https?://.*"
                  placeholder="https://"
                />
              </label>
              <label className="grid gap-1 font-medium text-sm">
                {t('environments.tier')}
                <select
                  defaultValue=""
                  name="tier"
                  className={environmentInput}
                >
                  <option value="">{t('environments.inferTier')}</option>
                  {[
                    'production',
                    'staging',
                    'testing',
                    'development',
                    'other',
                  ].map((tier) => (
                    <option key={tier}>{tier}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {kind === 'cleanup' && (
            <div className="grid gap-3 text-sm">
              <p>{t('environments.cleanupDescription')}</p>
              <label className="grid gap-1 font-medium">
                {t('environments.stopBefore')}
                <input
                  className={environmentInput}
                  name="before"
                  type="date"
                  required
                  max={dateValue(new Date(Date.now() - 7 * day))}
                />
              </label>
            </div>
          )}
          {kind === 'review' && (
            <div className="grid gap-3 text-sm">
              <p>{t('environments.reviewIntro')}</p>
              <ol className="list-decimal space-y-1 ps-5">
                <li>{t('environments.reviewStepOne')}</li>
                <li>{t('environments.reviewStepTwo')}</li>
                <li>{t('environments.reviewStepThree')}</li>
              </ol>
              <div className="relative">
                <pre className="glass-panel overflow-auto rounded-lg p-3 pe-10 text-xs">
                  {yaml}
                </pre>
                <div className="absolute end-2 top-2">
                  <CopyControl
                    value={yaml}
                    label={t('environments.copyYaml')}
                    iconOnly
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <a
                  className={environmentLink}
                  href="https://docs.gitlab.com/ci/review_apps/#configure-review-apps"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('environments.readDocs')}
                </a>
                <a
                  className={environmentLink}
                  href="https://docs.gitlab.com/ci/review_apps/#example-implementations"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('environments.examples')}
                </a>
              </div>
            </div>
          )}
          {'environment' in operation && (
            <p>
              {t(descriptions[operation.kind], {
                name: operation.environment.name,
                job: 'jobName' in operation ? operation.jobName : '',
              })}
            </p>
          )}
          {model.error && (
            <StatusMessage className="mt-3" error>
              {model.error}
            </StatusMessage>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={model.pending}
              className={environmentButton}
              onClick={model.closeDialog}
            >
              {t(kind === 'review' ? 'environments.close' : 'common.cancel')}
            </button>
            {kind !== 'review' && (
              <button
                type="submit"
                disabled={model.pending}
                className={`min-h-8 rounded-lg px-3 py-1.5 font-medium text-sm ${destructive ? 'bg-[#c91c00] text-white hover:bg-[#a91800]' : 'environments-primary'}`}
              >
                {model.pending
                  ? t('common.loading')
                  : kind === 'create'
                    ? t('common.save')
                    : kind === 'cleanup'
                      ? t('environments.clean')
                      : label}
              </button>
            )}
          </div>
        </form>
      </GlassDialog>
    );
  },
);
