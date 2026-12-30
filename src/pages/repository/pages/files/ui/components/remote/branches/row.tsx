import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId, Show } from 'solid-js';
import { getLocale, t } from '@/shared/lib/i18n';
import type { RepositoryBranch } from '@/shared/lib/repository-files/contracts';
import {
  ArrowDownToLine,
  ArrowRightArrowLeft,
  Check,
  CircleInfo,
  ClockArrowRotateLeft,
  CodeFork,
  CodeMerge,
  CodePullRequest,
  EllipsisVertical,
  Lock,
  LockOpen,
  Plus,
  TrashBin,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { canDelete } from '../../../../model/remote/repository';
import { FilesPageVM } from '../../../../model/vm';

import { BranchActivity } from '../activity/branch-activity';
export const BranchRow = (props: { branch: RepositoryBranch }) => {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  const branch = props.branch;
  const id = createUniqueId();
  const current = () => model.branchRef === branch.name;
  const expanded = () => ops.browser?.expanded === branch.name;
  return (
    <div
      class="repository-branch"
      data-active={current()}
      data-expanded={expanded()}
    >
      <div class="repository-branch-main flex min-w-0 items-center gap-2">
        <button
          type="button"
          class="repository-branch-name"
          title={branch.name}
          aria-current={current() ? 'true' : undefined}
          onClick={() => {
            ops.close();
            model.selectBranch(branch.name);
          }}
        >
          <span class="flex min-w-0 items-center gap-2">
            {current() ? (
              <Check className="shrink-0 text-brand" aria-hidden="true" />
            ) : (
              <CodeFork className="shrink-0 text-fg-muted" aria-hidden="true" />
            )}
            <span class="min-w-0 truncate font-mono font-semibold">
              {branch.name}
            </span>
            {branch.default && (
              <span class="repository-branch-tag">{t('files.default')}</span>
            )}
            {branch.protected && (
              <span
                class="repository-branch-state"
                title={t('files.protected')}
              >
                <Lock aria-label={t('files.protected')} />
                <span>{t('files.protected')}</span>
              </span>
            )}
            {branch.merged && (
              <span class="repository-branch-state" title={t('files.merged')}>
                <CodeMerge aria-label={t('files.merged')} />
                <span>{t('files.merged')}</span>
              </span>
            )}
            {ops.hasChanges(branch.name) && (
              <span class="repository-branch-tag">{t('review.changes')}</span>
            )}
          </span>
          <Show when={branch.commit}>
            {(commit) => (
              <span class="repository-branch-info">
                <span class="min-w-0 truncate" title={commit().title}>
                  <code>{commit().short_id}</code> · {commit().title}
                </span>
                <span class="min-w-0 truncate">
                  {commit().author_name}
                  {commit().committed_date && (
                    <time dateTime={commit().committed_date}>
                      {' '}
                      ·{' '}
                      {new Date(commit().committed_date).toLocaleDateString(
                        getLocale(),
                        { month: 'short', day: 'numeric' },
                      )}
                    </time>
                  )}
                </span>
              </span>
            )}
          </Show>
        </button>
        <BranchActivity name={branch.name} />
        <button
          type="button"
          class="gh-btn gh-btn-quiet gh-btn-icon repository-branch-compare"
          aria-label={`${t('files.compare')} · ${branch.name}`}
          title={t('files.compare')}
          onClick={() => ops.open('compare', branch)}
        >
          <ArrowRightArrowLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          class="gh-btn gh-btn-quiet gh-btn-icon"
          aria-label={`${t('common.actions')} · ${branch.name}`}
          aria-expanded={expanded()}
          aria-controls={id}
          title={t('common.actions')}
          onClick={(e) => {
            const row = e.currentTarget.closest('.repository-branch');
            ops.browser?.toggle(branch.name);
            if (expanded())
              queueMicrotask(() => {
                const actions = row?.querySelector(
                  '.repository-branch-actions',
                );
                const panel = row?.closest('.repository-branches-list');
                if (!actions || !panel || !row) return;
                if (row.clientHeight <= panel.clientHeight)
                  row.scrollIntoView({ block: 'nearest' });
                else actions.scrollIntoView({ block: 'start' });
              });
          }}
        >
          <EllipsisVertical aria-hidden="true" />
        </button>
      </div>
      <Show when={expanded()}>
        <div id={id} class="repository-branch-actions">
          <div class="repository-branch-identity flex min-w-0 basis-full items-center gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <code class="wrap-anywhere min-w-0">{branch.name}</code>
              <CopyButton
                label={t('branchDetails.copy')}
                value={branch.name}
                className="gh-btn gh-btn-sm gh-btn-quiet gh-btn-icon"
                iconOnly
              />
            </div>
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-quiet ms-auto"
              data-branch-info
              onClick={() => ops.open('branchDetails', branch)}
            >
              <CircleInfo aria-hidden="true" />
              {t('files.branchDetails')}
            </button>
          </div>
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            onClick={() => ops.open('history', branch)}
          >
            <ClockArrowRotateLeft aria-hidden="true" />
            {t('commits.history')}
          </button>
          <button
            type="button"
            class="gh-btn gh-btn-sm"
            data-branch-archive
            onClick={() => ops.open('archive', branch)}
          >
            <ArrowDownToLine aria-hidden="true" />
            {t('branchDetails.download')}
          </button>
          <button
            type="button"
            class="gh-btn gh-btn-sm repository-branch-compare-mobile"
            onClick={() => ops.open('compare', branch)}
          >
            <ArrowRightArrowLeft aria-hidden="true" />
            {t('files.compare')}
          </button>
          <Show when={ops.writableProject}>
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              onClick={() => ops.open('newBranch', branch)}
            >
              <Plus aria-hidden="true" />
              {t('files.newBranch')}
            </button>
          </Show>
          <Show
            when={
              ops.canCreateRequest && !model.activity.requests.has(branch.name)
            }
          >
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              disabled={ops.staleBranches}
              onClick={() => ops.composeRequest(branch.name)}
            >
              <CodePullRequest aria-hidden="true" />
              {t('mrManage.create')}
            </button>
          </Show>
          {ops.canProtect && (
            <button
              type="button"
              class="gh-btn gh-btn-sm"
              disabled={ops.staleBranches}
              onClick={() =>
                ops.open(branch.protected ? 'unprotect' : 'protect', branch)
              }
            >
              {branch.protected ? (
                <LockOpen aria-hidden="true" />
              ) : (
                <Lock aria-hidden="true" />
              )}
              {t(branch.protected ? 'files.unprotect' : 'files.protect')}
            </button>
          )}
          {ops.writableProject && canDelete(branch, model.defaultBranch) && (
            <button
              type="button"
              class="gh-btn gh-btn-sm gh-btn-danger"
              disabled={ops.staleBranches}
              onClick={() => ops.open('removeBranch', branch)}
            >
              <TrashBin aria-hidden="true" />
              {t('files.removeBranch')}
            </button>
          )}
        </div>
      </Show>
    </div>
  );
};
