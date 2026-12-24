import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import type { GithubChecks } from '../../../../model/github/ci/checks';
import {
  githubCiLink,
  githubPipelineStatus,
} from '../../../../model/github/ci/pipeline-status';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';
export const GithubExternalChecks = ({ model }: { model: GithubChecks }) => {
  const checks = derived(
    () =>
      model.checks.data?.pages
        .flatMap(({ items }) => items)
        .filter(({ app }) => app?.slug !== 'github-actions') ?? [],
  );
  return (
    <>
      {(() => {
        if (
          !checks.value.length &&
          !model.checks.hasNextPage &&
          !model.checks.error
        )
          return null;
        return (
          <details class="text-fg-muted text-xs">
            <summary class="cursor-pointer">{t('forge.checks')}</summary>
            <ForgeQueryStatus query={model.checks} />
            <ul class="mt-2 grid gap-1">
              {checks.value.map((check) => {
                const href = githubCiLink(check.details_url ?? check.html_url);
                return (
                  <li class="flex flex-wrap items-center gap-2">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        class="underline"
                      >
                        {check.name}
                      </a>
                    ) : (
                      check.name
                    )}
                    <PipelineStatus status={githubPipelineStatus(check)} />
                  </li>
                );
              })}
            </ul>
            <ForgeLoadMore query={model.checks} />
          </details>
        );
      })()}
    </>
  );
};
