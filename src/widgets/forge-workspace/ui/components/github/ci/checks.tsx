import { observer } from 'mobx-react-lite';
import { PipelineStatus } from '@/entities/gitlab-pipelines';
import { t } from '@/shared/lib/i18n';
import type { GithubChecks } from '../../../../model/github/ci/checks';
import {
  githubCiLink,
  githubPipelineStatus,
} from '../../../../model/github/ci/pipeline-status';
import { ForgeLoadMore } from '../../load-more';
import { ForgeQueryStatus } from '../../query-status';

export const GithubExternalChecks = observer(
  ({ model }: { model: GithubChecks }) => {
    const checks =
      model.checks.data?.pages
        .flatMap(({ items }) => items)
        .filter(({ app }) => app?.slug !== 'github-actions') ?? [];
    if (!checks.length && !model.checks.hasNextPage && !model.checks.error)
      return null;
    return (
      <details className="text-fg-muted text-xs">
        <summary className="cursor-pointer">{t('forge.checks')}</summary>
        <ForgeQueryStatus query={model.checks} />
        <ul className="mt-2 grid gap-1">
          {checks.map((check) => {
            const href = githubCiLink(check.details_url ?? check.html_url);
            return (
              <li key={check.id} className="flex flex-wrap items-center gap-2">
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
                )}
                <PipelineStatus status={githubPipelineStatus(check)} />
              </li>
            );
          })}
        </ul>
        <ForgeLoadMore query={model.checks} />
      </details>
    );
  },
);
