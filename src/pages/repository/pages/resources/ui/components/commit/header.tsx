import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { PipelineStatus } from '@/entities/gitlab-pipelines/ui';
import { PatchFeedback } from '@/features/download-patch/ui';
import { t } from '@/shared/lib/i18n';
import {
  ArrowRotateLeft,
  ChevronDown,
  CodeCommit,
  CodeFork,
  FolderOpen,
  Plus,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { Timestamp } from '@/widgets/request-review/ui/components/header/timestamp';
import { ProjectResourcePageVM } from '../../../model/vm';
import { CommitRefs } from './refs';
import { CommitRequests } from './requests';
import { Signature } from './signature';

export function CommitHeader() {
  const model = useViewModel(ProjectResourcePageVM);
  const { commitInfo: info, commitActions: actions } = model;
  const { downloads } = info;
  return (
    <Show when={model.commit} keyed>
      {(commit) => {
        const message = commit.message?.trim();
        const body = message?.startsWith(commit.title)
          ? message.slice(commit.title.length).trim()
          : message;
        return (
          <header class="commit-detail">
            <div class="commit-title-bar">
              <div class="commit-identity flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
                <CodeCommit
                  className="size-4 text-fg-muted"
                  aria-hidden="true"
                />
                <code title={commit.id}>{commit.short_id}</code>
                <CopyButton
                  className="gh-btn gh-btn-quiet gh-btn-sm gh-btn-icon"
                  value={commit.id}
                  label={t('environments.copySha')}
                  iconOnly
                />
                <Show when={commit.last_pipeline}>
                  {(pipeline) => (
                    <Link
                      href={model.links?.pipeline(pipeline())}
                      className="inline-flex items-center gap-1 text-xs hover:underline"
                    >
                      <PipelineStatus
                        status={pipeline().status}
                        iconOnly
                        compact
                      />
                      #{pipeline().id}
                    </Link>
                  )}
                </Show>
                <Show when={commit.stats}>
                  {(stats) => (
                    <span class="commit-stats inline-flex gap-1.5 font-mono text-xs">
                      <span class="text-success-fg">+{stats().additions}</span>
                      <span class="text-danger-fg">−{stats().deletions}</span>
                    </span>
                  )}
                </Show>
              </div>
              <div class="commit-actions">
                <Link
                  className="gh-btn gh-btn-sm"
                  href={info.fileHref()}
                  title={t('commits.browse')}
                  aria-label={t('commits.browse')}
                >
                  <FolderOpen aria-hidden="true" />
                  <span>{t('common.files')}</span>
                </Link>
                <Show when={actions.canCreateBranch}>
                  <button
                    class="gh-btn gh-btn-sm"
                    type="button"
                    data-commit-action="branch"
                    aria-label={t('files.newBranch')}
                    title={t('commits.branch')}
                    onClick={() => actions.open('branch')}
                  >
                    <Plus aria-hidden="true" />
                    <span>{t('files.newBranch')}</span>
                    <span class="commit-action-short">{t('files.branch')}</span>
                  </button>
                </Show>
                <Show when={actions.available}>
                  <button
                    class="gh-btn gh-btn-sm"
                    type="button"
                    data-commit-action="cherry_pick"
                    aria-label={t('commits.cherry_pick')}
                    onClick={() => actions.open('cherry_pick')}
                  >
                    <CodeFork aria-hidden="true" />
                    <span>{t('commits.cherry_pick')}</span>
                    <span class="commit-action-short">
                      {t('commits.pickShort')}
                    </span>
                  </button>
                  <button
                    class="gh-btn gh-btn-sm"
                    type="button"
                    data-commit-action="revert"
                    aria-label={t('commits.revert')}
                    onClick={() => actions.open('revert')}
                  >
                    <ArrowRotateLeft aria-hidden="true" />
                    <span>{t('commits.revert')}</span>
                    <span class="commit-action-short">
                      {t('commits.revertShort')}
                    </span>
                  </button>
                </Show>
              </div>
            </div>
            <h2 class="wrap-anywhere font-semibold text-xl leading-snug">
              {commit.title}
            </h2>
            <div class="commit-author">
              <span
                class="font-medium text-fg-default"
                title={commit.author_email}
              >
                {commit.author_name}
              </span>
              {(commit.authored_date || commit.committed_date) && (
                <Timestamp
                  value={commit.authored_date || commit.committed_date}
                />
              )}
              {commit.committer_name &&
                commit.committer_name !== commit.author_name && (
                  <span title={commit.committer_email}>
                    {t('commits.committer', { name: commit.committer_name })}
                  </span>
                )}
              <Signature />
            </div>
            {body && (
              <p class="wrap-anywhere whitespace-pre-wrap font-mono text-sm">
                {body}
              </p>
            )}
            <div class="commit-metadata">
              <Show when={info.parents.length}>
                <div class="commit-parents">
                  {t(
                    info.parents.length === 1
                      ? 'commits.parent'
                      : 'commits.parents',
                  )}
                  <For each={info.parents}>
                    {(sha) => (
                      <Link
                        className="font-mono text-fg-link hover:underline"
                        href={model.links?.commit(sha)}
                        title={sha}
                      >
                        {sha.slice(0, 8)}
                      </Link>
                    )}
                  </For>
                </div>
              </Show>
              <Show when={info.target}>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 text-fg-link hover:underline"
                  aria-expanded={info.showRefs}
                  data-commit-refs
                  onClick={info.toggleRefs}
                >
                  {t('commits.refs')}
                  <ChevronDown
                    aria-hidden="true"
                    className={info.showRefs ? 'rotate-180' : ''}
                  />
                </button>
              </Show>
              <Show when={downloads.available}>
                <div class="commit-download">
                  {t('commits.download')}
                  <For each={['diff', 'patch'] as const}>
                    {(format) => (
                      <button
                        type="button"
                        disabled={downloads.busy}
                        data-patch-format={format}
                        class="text-fg-link hover:underline"
                        title={t(
                          format === 'diff'
                            ? 'patchExport.diff'
                            : 'patchExport.patch',
                        )}
                        onClick={() => void downloads.save(format)}
                      >
                        .{format}
                      </button>
                    )}
                  </For>
                  <PatchFeedback
                    busy={downloads.busy}
                    fallback={downloads.fallback}
                  />
                </div>
              </Show>
            </div>
            <Show when={info.showRefs}>
              <CommitRefs />
            </Show>
            <CommitRequests />
            <Show when={actions.saved} keyed>
              {(result) => (
                <div
                  role="status"
                  class="commit-saved"
                  data-created={result.kind}
                >
                  {result.kind === 'branch'
                    ? t('commits.branchCreated')
                    : t('commits.created', { branch: result.branch })}
                  <Link
                    className="font-mono text-fg-link hover:underline"
                    href={
                      result.kind === 'branch'
                        ? model.links?.branch(result.branch)
                        : model.links?.commit(result.id)
                    }
                  >
                    {result.kind === 'branch'
                      ? result.branch
                      : result.id.slice(0, 8)}
                  </Link>
                </div>
              )}
            </Show>
          </header>
        );
      }}
    </Show>
  );
}
