import { observer } from 'mobx-react-lite';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import type { GithubChecks } from '../../../model/github/ci/checks';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

const link = (value?: string | null) =>
  value ? parseWebUrl(value)?.href : undefined;
const status = (value: string) => value.replaceAll('_', ' ');

export const GithubChecksPanel = observer(
  ({ model }: { model: GithubChecks }) => {
    const { checks, runs, jobs, selectedRun, jobLog } = model;
    const canManage =
      model.review.pullActions.permissions.data?.permissions?.push;
    const action = selectedRun?.status === 'completed' ? 'rerun' : 'cancel';
    return (
      <section className="grid min-w-0 gap-2">
        <h2 className="font-semibold text-fg-muted text-sm">
          {t('forge.checks')}
        </h2>
        <ForgeQueryStatus query={checks} />
        <ul className="grid gap-1 text-sm">
          {checks.data?.pages
            .flatMap(({ items }) => items)
            .map((check) => {
              const href = link(check.details_url ?? check.html_url);
              return (
                <li
                  key={check.id}
                  className="flex flex-wrap items-center gap-2"
                >
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="underline"
                    >
                      {check.name}
                    </a>
                  ) : (
                    check.name
                  )}{' '}
                  <span className="text-fg-muted">
                    {status(check.conclusion ?? check.status)}
                  </span>
                </li>
              );
            })}
        </ul>
        <ForgeLoadMore query={checks} />
        <h3 className="font-semibold text-fg-muted text-sm">GitHub Actions</h3>
        <ForgeQueryStatus query={runs} />
        <ul className="grid gap-1">
          {runs.data?.pages
            .flatMap(({ items }) => items)
            .map((run) => (
              <li key={run.id}>
                <button
                  type="button"
                  className="glass-control rounded px-2 py-1 text-sm"
                  aria-pressed={model.runId === run.id}
                  onClick={() => model.select(run)}
                >
                  {run.name} · {status(run.conclusion ?? run.status)}
                </button>
              </li>
            ))}
        </ul>
        <ForgeLoadMore query={runs} />
        {selectedRun && (
          <div className="grid min-w-0 gap-2 border-[var(--glass-border)] border-t pt-2">
            {canManage && (
              <button
                type="button"
                className="glass-control w-fit rounded px-2 py-1 text-sm"
                disabled={model.busy}
                onClick={() => {
                  const label = t(
                    action === 'rerun'
                      ? 'forge.rerunWorkflow'
                      : 'forge.cancelWorkflow',
                  );
                  if (window.confirm(label)) void model.act(action);
                }}
              >
                {t(
                  action === 'rerun'
                    ? 'forge.rerunWorkflow'
                    : 'forge.cancelWorkflow',
                )}
              </button>
            )}
            <ForgeQueryStatus query={jobs} />
            <ul className="grid gap-1 text-sm">
              {jobs.data?.pages
                .flatMap(({ items }) => items)
                .map((job) => {
                  const href = link(job.html_url);
                  return (
                    <li
                      key={job.id}
                      className="flex flex-wrap items-center gap-2"
                    >
                      {job.name} ·{' '}
                      <span className="text-fg-muted">
                        {status(job.conclusion ?? job.status)}
                      </span>
                      <button
                        type="button"
                        className="glass-control rounded px-2 py-1"
                        aria-expanded={model.logId === job.id}
                        onClick={() => model.selectLog(job.id)}
                      >
                        {t('forge.jobLog')}
                      </button>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="underline"
                        >
                          {t('forge.openJobLog')}
                        </a>
                      )}
                    </li>
                  );
                })}
            </ul>
            {model.logId !== null && (
              <div className="min-w-0">
                <ForgeQueryStatus query={jobLog} />
                {jobLog.data !== undefined && (
                  <pre className="max-h-80 overflow-auto rounded-lg bg-[var(--glass-control)] p-3 font-mono text-xs">
                    {jobLog.data}
                  </pre>
                )}
              </div>
            )}
            <ForgeLoadMore query={jobs} />
          </div>
        )}
        {model.error && <p role="alert">{model.error}</p>}
      </section>
    );
  },
);
