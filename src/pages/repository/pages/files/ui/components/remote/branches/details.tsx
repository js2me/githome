import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import {
  ArrowsRotateRight,
  CodeCommit,
  Lock,
  LockOpen,
} from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { FilesPageVM } from '../../../../model/vm';
import { BranchGrants } from './grants';

const directions = ['behind', 'ahead'] as const;
const access = [
  ['can_push', 'branchDetails.push'],
  ['developers_can_push', 'branchDetails.developerPush'],
  ['developers_can_merge', 'branchDetails.developerMerge'],
] as const;

export function BranchDetails() {
  const model = useViewModel(FilesPageVM);
  const ops = model.operations;
  return (
    <>
      <div class="gh-dialog-body repository-branch-details grid gap-4">
        <div class="flex min-w-0 items-center gap-2">
          <code class="wrap-anywhere min-w-0 flex-1 font-semibold">
            {ops.target?.name}
          </code>
          <button
            type="button"
            class="gh-btn gh-btn-sm gh-btn-icon gh-btn-quiet"
            disabled={ops.busy}
            title={t('branchDetails.refresh')}
            aria-label={t('branchDetails.refresh')}
            data-branch-refresh
            onClick={() => void ops.loadBranchDetails()}
          >
            <ArrowsRotateRight aria-hidden="true" />
          </button>
        </div>
        <Show when={ops.branchDetails} keyed>
          {({ branch, base, sha, divergence, rules }) => (
            <>
              <div class="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                <CodeCommit
                  className="shrink-0 text-fg-muted"
                  aria-hidden="true"
                />
                <Link
                  href={model.commitLinks?.commit(sha)}
                  onClick={ops.close}
                  title={sha}
                  className="font-mono text-fg-link hover:underline"
                >
                  {sha.slice(0, 8)}
                </Link>
                <CopyButton
                  iconOnly
                  value={sha}
                  label={t('environments.copySha')}
                  className="gh-btn gh-btn-quiet gh-btn-sm gh-btn-icon"
                />
                <span class="wrap-anywhere min-w-0 flex-1">
                  {branch.commit?.title}
                </span>
              </div>
              {branch.default ? (
                <span class="repository-branch-tag justify-self-start">
                  {t('files.default')}
                </span>
              ) : (
                base && (
                  <section class="grid min-w-0 gap-2">
                    <h3 class="wrap-anywhere font-semibold text-sm">
                      {t('branchDetails.against', { branch: base })}
                    </h3>
                    {divergence ? (
                      <div class="grid min-w-0 grid-cols-2 gap-2">
                        <For each={directions}>
                          {(direction) => {
                            const count = divergence[direction];
                            return (
                              <button
                                type="button"
                                class="repository-branch-count"
                                disabled={!count.count}
                                data-branch-range={direction}
                                title={
                                  count.count ? t('commits.history') : undefined
                                }
                                onClick={() =>
                                  ops.open('history', undefined, undefined, {
                                    ref: count.range,
                                    path: '',
                                  })
                                }
                              >
                                <span class="wrap-anywhere">
                                  {t(`branchDetails.${direction}`)}
                                </span>
                                <strong class="tabular-nums">
                                  {count.partial
                                    ? t('branchDetails.atLeast', {
                                        count: count.count,
                                      })
                                    : count.count}
                                </strong>
                              </button>
                            );
                          }}
                        </For>
                      </div>
                    ) : (
                      <p role="status" class="gh-hint">
                        {t('branchDetails.countError')}
                      </p>
                    )}
                  </section>
                )
              )}
              <section class="grid min-w-0 gap-2">
                <h3 class="flex items-center gap-2 font-semibold text-sm">
                  {branch.protected ? (
                    <Lock aria-hidden="true" />
                  ) : (
                    <LockOpen aria-hidden="true" />
                  )}
                  {t(
                    branch.protected
                      ? 'files.protected'
                      : 'branchDetails.unprotected',
                  )}
                </h3>
                <dl class="grid gap-1 text-[13px]">
                  <For each={access}>
                    {([field, label]) => (
                      <Show when={typeof branch[field] === 'boolean'}>
                        <div class="flex items-baseline justify-between gap-2">
                          <dt class="text-fg-muted">{t(label)}</dt>
                          <dd data-branch-grant={field}>
                            {t(
                              branch[field]
                                ? 'protection.yes'
                                : 'protection.no',
                            )}
                          </dd>
                        </div>
                      </Show>
                    )}
                  </For>
                </dl>
                <Show when={branch.protected}>
                  <For
                    each={rules}
                    fallback={
                      <p class="gh-hint" role="status">
                        {t('branchDetails.rulesError')}
                      </p>
                    }
                  >
                    {(rule) => (
                      <section
                        data-branch-rule={rule.name}
                        class="repository-branch-permissions"
                      >
                        <div class="flex flex-wrap items-center gap-2">
                          <code class="wrap-anywhere font-semibold text-xs">
                            {rule.name}
                          </code>
                          {rule.inherited && (
                            <span class="gh-hint">
                              {t('protection.inherited')}
                            </span>
                          )}
                        </div>
                        <BranchGrants rule={rule} />
                      </section>
                    )}
                  </For>
                  {(rules?.length ?? 0) > 1 && (
                    <p class="gh-hint">{t('protection.overlap')}</p>
                  )}
                </Show>
              </section>
            </>
          )}
        </Show>
      </div>
      <footer class="gh-dialog-foot">
        <Link
          className="gh-btn gh-btn-quiet"
          href={model.branchSettingsHref}
          onClick={ops.close}
        >
          {t('protection.title')}
        </Link>
        <button
          type="button"
          class="gh-btn"
          onClick={() => ops.open('compare', ops.target)}
        >
          {t('files.compare')}
        </button>
      </footer>
    </>
  );
}
