import { useViewModel } from 'mobx-view-model-solid';
import { createSignal, For, Show } from 'solid-js';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { pipelineLink } from '@/shared/api/gitlab/endpoints/merge-requests/reports/train';
import { t } from '@/shared/lib/i18n';
import { ACCOUNT_QUERY } from '@/shared/lib/navigation/account-location';
import { ArrowUpRightFromSquare } from '@/shared/lib/solid/icons';
import { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';

export function MrTrain() {
  const merge = useViewModel(MergeRequestDetailVM).merge;
  const reports = merge.reports;
  const [all, setAll] = createSignal(false);
  return (
    <Show when={reports.train} keyed>
      {(train) => {
        const scope = reports.scope;
        if (!scope) return null;
        const total = train.ordered.length;
        const start = () =>
          all() ? 0 : Math.max(0, Math.min(total - 5, train.index - 2));
        const visible = () =>
          all() ? train.ordered : train.ordered.slice(start(), start() + 5);
        const account = new URLSearchParams({
          [ACCOUNT_QUERY]: scope.connection.id,
        });
        return (
          <>
            <strong data-train-position={train.index + 1}>
              {train.index >= 0
                ? t('mrReports.position', { position: train.index + 1, total })
                : t(total ? 'mrReports.notInTrain' : 'mrReports.emptyTrain', {
                    total,
                  })}
            </strong>
            <div class="flex flex-wrap items-center gap-2">
              {total > 5 && (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm"
                  data-train-all
                  aria-expanded={all()}
                  onClick={() => setAll(!all())}
                >
                  {t(all() ? 'mrReports.neighbors' : 'mrReports.showAll', {
                    total,
                  })}
                </button>
              )}
              <Show when={reports.active?.place === 'panel' && merge.canOpen}>
                <button
                  type="button"
                  data-train-manage
                  class="gh-btn gh-btn-sm"
                  onClick={async () => {
                    await merge.open();
                    if (merge.dialog.current?.open && reports.showTrain)
                      reports.toggle('dialog', 'train');
                  }}
                >
                  {t('mrReports.manage')}
                </button>
              </Show>
            </div>
            <Show when={total}>
              <ol
                class="mr-report-list"
                classList={{ 'mr-report-scroll': all() }}
              >
                <For each={visible()}>
                  {(entry, index) => {
                    const mr = entry.merge_request;
                    const current = mr.id === scope.mr.id;
                    const url = pipelineLink(scope.connection.gitlabUrl, entry);
                    const href = `/repository/${scope.project.id}/merge-requests/${mr.iid}?${account}`;
                    return (
                      <li
                        data-train-entry={mr.iid}
                        aria-current={current ? 'step' : undefined}
                      >
                        <div class="flex min-w-0 items-start gap-2">
                          <span class="shrink-0 whitespace-nowrap font-mono text-fg-muted tabular-nums">
                            {start() + index() + 1}.
                          </span>
                          <Show
                            when={!current}
                            fallback={
                              <strong>
                                !{mr.iid} {mr.title}
                              </strong>
                            }
                          >
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              !{mr.iid} {mr.title}
                            </a>
                          </Show>
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                          <span class="text-fg-muted">
                            {t(`mrReports.car.${entry.status}`)}
                          </span>
                          <Show when={entry.pipeline} keyed>
                            {(pipeline) => (
                              <>
                                <PipelineStatus status={pipeline.status} />
                                <Show
                                  when={url}
                                  fallback={<span>#{pipeline.id}</span>}
                                >
                                  <a
                                    href={url}
                                    class="inline-flex items-center gap-1"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    #{pipeline.id}
                                    <ArrowUpRightFromSquare aria-hidden="true" />
                                  </a>
                                </Show>
                              </>
                            )}
                          </Show>
                        </div>
                      </li>
                    );
                  }}
                </For>
              </ol>
            </Show>
          </>
        );
      }}
    </Show>
  );
}
