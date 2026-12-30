import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, For, onCleanup, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowsRotateRight,
  CircleDashed,
  Persons,
} from '@/shared/lib/solid/icons';
import { GitlabAvatar } from '@/shared/ui/gitlab-avatar/ui';
import { GitlabUserPopover } from '@/shared/ui/gitlab-user-popover/ui';
import { MergeRequestDetailVM } from '../../../../../model/merge-request-detail';
import { MrRelatedIssue } from './mr-related-issue';
import './relations.css';

export function MrRelatedPanel() {
  const related = useViewModel(MergeRequestDetailVM).related;
  const id = createUniqueId();
  const issues = () => related.active === 'issues';
  const searchLabel = () =>
    t(issues() ? 'mrRelated.filterIssues' : 'mrRelated.filterPeople');
  onCleanup(related.close);
  return (
    <Show when={related.scope}>
      <section class="mr-related" aria-label={t('mrRelated.context')}>
        <div class="flex flex-wrap gap-1">
          <For each={['issues', 'people'] as const}>
            {(kind) => {
              const expanded = () => related.active === kind;
              return (
                <button
                  type="button"
                  class="gh-btn gh-btn-sm gh-btn-quiet"
                  data-related-toggle={kind}
                  aria-expanded={expanded()}
                  aria-controls={expanded() ? id : undefined}
                  disabled={!related.online}
                  title={related.online ? undefined : t('connection.offline')}
                  onClick={() => related.toggle(kind)}
                >
                  {kind === 'issues' ? (
                    <CircleDashed aria-hidden="true" />
                  ) : (
                    <Persons aria-hidden="true" />
                  )}
                  {t(kind === 'issues' ? 'issues.title' : 'mrRelated.people')}
                </button>
              );
            }}
          </For>
        </div>
        <Show when={related.active}>
          <div
            id={id}
            data-related-open={related.active}
            aria-busy={related.loading}
          >
            <div class="flex min-w-0 items-center gap-1.5">
              <Show when={(related.count ?? 0) > 5}>
                <input
                  class="gh-input min-w-0 flex-1"
                  type="search"
                  data-related-search
                  aria-label={searchLabel()}
                  placeholder={searchLabel()}
                  value={related.search}
                  onInput={(event) =>
                    related.setSearch(event.currentTarget.value)
                  }
                />
              </Show>
              <span class="text-fg-muted tabular-nums" role="status">
                {related.loading
                  ? t('common.loading')
                  : related.count != null
                    ? related.count > 5
                      ? `${related.rows.length} / ${related.count}`
                      : `${t(issues() ? 'issues.links' : 'mrRelated.people')} · ${related.count}`
                    : ''}
              </span>
              <button
                type="button"
                class="gh-btn gh-btn-sm ms-auto"
                data-related-refresh
                aria-label={t('pipelines.refresh')}
                title={t('pipelines.refresh')}
                disabled={related.loading || !related.online}
                onClick={() => void related.refresh()}
              >
                <ArrowsRotateRight aria-hidden="true" />
              </button>
            </div>
            <Show when={related.error} keyed>
              {(message) => (
                <p role="alert" class="gh-error">
                  {t(message)}
                </p>
              )}
            </Show>
            <Show when={related.missing} keyed>
              {(missing) => (
                <p
                  role="status"
                  class="text-fg-muted"
                  data-related-missing={missing}
                >
                  {t(`mrRelated.missing.${missing}`)}
                </p>
              )}
            </Show>
            <Show
              when={
                related.results &&
                !related.rows.length &&
                (!related.missing || related.search)
              }
            >
              <p role="status" class="text-fg-muted">
                {t(
                  related.search
                    ? 'mrRelated.noMatches'
                    : issues()
                      ? 'mrRelated.emptyIssues'
                      : 'mrRelated.emptyPeople',
                )}
              </p>
            </Show>
            <ul>
              <For each={related.rows}>
                {(row) =>
                  row.kind === 'issues' ? (
                    <MrRelatedIssue
                      issue={row.issue}
                      closing={row.closing}
                      reference={row.reference}
                    />
                  ) : (
                    <li data-related-person={row.user.id}>
                      <GitlabUserPopover
                        className="flex w-full min-w-0 items-center gap-2"
                        user={row.user}
                        connection={related.scope?.connection}
                      >
                        <GitlabAvatar
                          name={row.user.name}
                          avatarUrl={row.user.avatar_url}
                          className="size-6 shrink-0 rounded-full object-cover"
                        />
                        <span class="grid min-w-0">
                          <span class="font-medium">{row.user.name}</span>
                          <span class="text-fg-muted">
                            @{row.user.username}
                          </span>
                        </span>
                      </GitlabUserPopover>
                    </li>
                  )
                }
              </For>
            </ul>
          </div>
        </Show>
      </section>
    </Show>
  );
}
