import {
  ArrowRight,
  ArrowUpRightFromSquare,
  CodeFork,
  CodePullRequest,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { MrStateBadge } from '@/entities/gitlab-merge-requests';
import type { ForgePullRequest } from '@/shared/api/forge/contracts';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import type { ForgeWorkspaceVM } from '../../../model/workspace';

export const GithubReviewHeader = observer(
  ({
    model,
    request,
  }: {
    model: ForgeWorkspaceVM;
    request: ForgePullRequest;
  }) => {
    const webUrl = parseWebUrl(request.webUrl);
    const author = request.author;
    return (
      <header
        className="@container min-w-0"
        aria-label={t('review.mergeRequestSummary')}
      >
        <div className="flex min-w-0 flex-col gap-3 pb-3">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 max-w-full flex-auto items-center gap-1.5 text-fg-muted text-xs">
              <CodePullRequest
                className="size-4 shrink-0 text-[var(--glass-accent)]"
                aria-hidden
              />
              <button
                className="min-w-0 cursor-pointer truncate hover:underline"
                type="button"
                onClick={() =>
                  model.repository &&
                  model.openGithubResource(model.repository, null)
                }
              >
                {model.repository}
              </button>
              <span className="shrink-0 font-mono font-semibold text-fg-default">
                #{request.number}
              </span>
              <MrStateBadge
                mergeRequest={{
                  state: request.state === 'open' ? 'opened' : request.state,
                  draft: request.draft,
                }}
              />
            </div>
            {webUrl && (
              <a
                className="glass-control inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs"
                href={webUrl.href}
                target="_blank"
                rel="noreferrer"
                aria-label={t('forge.openOnProvider')}
              >
                GitHub{' '}
                <ArrowUpRightFromSquare className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
          <h1 className="m-0 font-semibold @lg:text-[26px] text-fg-default text-xl leading-tight tracking-tight [overflow-wrap:anywhere]">
            {request.title}
          </h1>
          <div className="flex min-w-0 max-w-full items-center gap-1.5 text-fg-muted text-xs">
            <CodeFork
              className="@md:block hidden size-4 shrink-0"
              aria-hidden
            />
            <code className="truncate">{request.sourceBranch}</code>
            <ArrowRight className="size-3.5 shrink-0" aria-hidden />
            <code className="truncate">{request.targetBranch}</code>
          </div>
        </div>
        {author && (
          <div className="flex items-center gap-2 py-1 font-medium text-xs">
            {author.avatarUrl && (
              <img
                className="size-5 shrink-0 rounded-md object-cover"
                src={author.avatarUrl}
                alt=""
              />
            )}
            <span>{author.name || author.username}</span>
          </div>
        )}
      </header>
    );
  },
);
