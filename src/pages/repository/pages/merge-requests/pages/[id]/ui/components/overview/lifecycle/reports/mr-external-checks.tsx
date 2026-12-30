import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { serviceHost } from '@/shared/api/gitlab/endpoints/merge-requests/reports/external';
import { t } from '@/shared/lib/i18n';
import { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';

export function MrExternalChecks() {
  const reports = useViewModel(MergeRequestDetailVM).merge.reports;
  return (
    <Show when={reports.external} keyed>
      {(data) => {
        const total = data.items.length;
        const passed = data.items.filter(
          (item) => item.status === 'passed',
        ).length;
        return (
          <>
            <strong>
              {t(total ? 'mrReports.summary' : 'mrReports.emptyChecks', {
                passed,
                total,
              })}
            </strong>
            <ul class="mr-report-list">
              <For each={data.items}>
                {(item) => {
                  const host = serviceHost(item);
                  const selected = () => reports.candidate === item;
                  return (
                    <li data-check-id={item.id} data-check-status={item.status}>
                      <div class="flex flex-wrap items-center gap-2">
                        <strong class="me-auto min-w-0">{item.name}</strong>
                        <span class="mr-report-state">
                          {t(`mrReports.check.${item.status}`)}
                        </span>
                      </div>
                      <div class="flex flex-wrap items-center gap-2">
                        {host && (
                          <span class="min-w-0 text-fg-muted">{host}</span>
                        )}
                        <Show
                          when={
                            data.canRetry &&
                            item.status === 'failed' &&
                            !selected()
                          }
                        >
                          <button
                            type="button"
                            class="gh-btn gh-btn-sm ms-auto"
                            data-check-retry
                            disabled={!reports.canRetry || !!reports.candidate}
                            aria-label={t('mrReports.retry', {
                              name: item.name,
                            })}
                            onClick={() => reports.select(item)}
                          >
                            {t('common.retry')}
                          </button>
                        </Show>
                      </div>
                      <Show when={selected()}>
                        <p>
                          {t('mrReports.confirm', {
                            service: host ?? item.name,
                            sha: reports.scope?.mr.sha?.slice(0, 10),
                          })}
                        </p>
                        <div class="flex flex-wrap justify-end gap-2">
                          <button
                            class="gh-btn gh-btn-sm"
                            data-check-cancel
                            type="button"
                            disabled={reports.saving}
                            onClick={() => reports.select()}
                          >
                            {t('common.cancel')}
                          </button>
                          <button
                            class="gh-btn gh-btn-sm gh-btn-primary"
                            data-check-confirm
                            type="button"
                            disabled={!reports.canRetry}
                            onClick={() => void reports.retry()}
                          >
                            {t(
                              reports.saving
                                ? 'common.loading'
                                : 'mrReports.request',
                            )}
                          </button>
                        </div>
                      </Show>
                    </li>
                  );
                }}
              </For>
            </ul>
          </>
        );
      }}
    </Show>
  );
}
