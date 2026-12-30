import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowsRotateRight,
  ChevronDown,
  CodeMerge,
  ShieldCheck,
} from '@/shared/lib/solid/icons';
import type { ReportPlace } from '../../../../../model/merge/reports/session';
import { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { MrExternalChecks } from './mr-external-checks';
import { MrTrain } from './mr-train';
import './reports.css';

export const MrReports = (props: { place: ReportPlace }) => {
  const reports = useViewModel(MergeRequestDetailVM).merge.reports;
  onCleanup(() => reports.close(props.place));
  return (
    <Show when={reports.showTrain || reports.showExternal}>
      <section class="mr-reports" data-mr-reports={props.place}>
        <For each={['train', 'external'] as const}>
          {(kind) => {
            const id = createUniqueId();
            const train = kind === 'train';
            const open = () =>
              reports.active?.place === props.place &&
              reports.active?.kind === kind;
            return (
              <Show when={train ? reports.showTrain : reports.showExternal}>
                <div>
                  <button
                    type="button"
                    data-report-toggle={kind}
                    aria-expanded={open()}
                    aria-controls={open() ? id : undefined}
                    disabled={!reports.online || reports.saving}
                    onClick={() => reports.toggle(props.place, kind)}
                  >
                    {train ? (
                      <CodeMerge aria-hidden="true" />
                    ) : (
                      <ShieldCheck aria-hidden="true" />
                    )}
                    <span>
                      {t(train ? 'mrReports.train' : 'mrReports.external')}
                    </span>
                    <ChevronDown aria-hidden="true" />
                  </button>
                  <Show when={open()}>
                    <div
                      id={id}
                      class="mr-report-content"
                      data-report-open={kind}
                    >
                      <div class="mr-report-tools">
                        <code
                          title={
                            train
                              ? reports.scope?.mr.target_branch
                              : reports.scope?.mr.sha
                          }
                        >
                          {train
                            ? reports.scope?.mr.target_branch
                            : reports.scope?.mr.sha?.slice(0, 10)}
                        </code>
                        <button
                          type="button"
                          class="gh-btn gh-btn-sm"
                          data-report-refresh
                          disabled={!reports.ready || !!reports.candidate}
                          title={t('pipelines.refresh')}
                          aria-label={t('pipelines.refresh')}
                          onClick={() => void reports.refresh()}
                        >
                          <ArrowsRotateRight
                            aria-hidden="true"
                            className={
                              reports.loading ? 'motion-safe:animate-spin' : ''
                            }
                          />
                        </button>
                      </div>
                      <Show when={reports.accepted}>
                        <p role="status" data-report-accepted>
                          {t('mrReports.accepted')}
                        </p>
                      </Show>
                      <Show when={reports.issue}>
                        {(issue) => (
                          <p class="gh-error" role="alert" data-report-error>
                            {t(issue())}
                          </p>
                        )}
                      </Show>
                      <Show
                        when={
                          reports.loading && !reports.train && !reports.external
                        }
                      >
                        <p role="status">{t('common.loading')}</p>
                      </Show>
                      {train ? <MrTrain /> : <MrExternalChecks />}
                    </div>
                  </Show>
                </div>
              </Show>
            );
          }}
        </For>
        {!reports.online && (
          <p class="px-2 pb-2 text-fg-muted">{t('connection.offline')}</p>
        )}
      </section>
    </Show>
  );
};
