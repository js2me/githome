import { observer } from 'mobx-react-lite';
import { MrStateBadge } from '@/entities/gitlab-merge-requests';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { MarkdownBaseUrl } from '@/shared/ui/markdown/model/context';
import { Markdown } from '@/shared/ui/markdown/ui';
import type { ForgeWorkspaceVM } from '../../model/vm';
import { BitbucketChanges } from './bitbucket/changes';
import { ForgeQueryStatus } from './query-status';
import { ForgeRequestDiscussion } from './request-discussion';
import { ForgeTabs } from './tabs';

export const ForgeRequestDetails = observer(
  ({ model }: { model: ForgeWorkspaceVM }) => {
    const pullRequest = model.pullRequest.data;
    const { showChanges } = model;
    const webUrl = pullRequest && parseWebUrl(pullRequest.webUrl);
    return (
      <div className="grid min-w-0 gap-4">
        <ForgeQueryStatus query={model.pullRequest} />
        {pullRequest && (
          <MarkdownBaseUrl.Provider value={webUrl?.href}>
            <h1 className="break-words font-bold text-xl">
              #{pullRequest.number} {pullRequest.title}
            </h1>
            <p className="break-all text-fg-muted text-sm">
              {pullRequest.author?.name} · {pullRequest.sourceBranch} →{' '}
              {pullRequest.targetBranch}
            </p>
            {Boolean(pullRequest.revision) && (
              <div className="flex flex-wrap items-center gap-3">
                <MrStateBadge
                  mergeRequest={{
                    state:
                      pullRequest.state === 'open'
                        ? 'opened'
                        : pullRequest.state,
                    draft: pullRequest.draft,
                  }}
                />
                <ForgeTabs
                  label={t('forge.pullRequests')}
                  tabs={[
                    {
                      label: t('workbench.overview'),
                      active: !showChanges,
                      onSelect: () => model.setChangesView(false),
                    },
                    {
                      label: t('review.changes'),
                      active: showChanges,
                      onSelect: () => model.setChangesView(true),
                    },
                  ]}
                />
              </div>
            )}
            {webUrl && (
              <a
                className="w-fit text-[var(--glass-accent)] underline"
                href={webUrl.href}
                target="_blank"
                rel="noreferrer"
              >
                {t('forge.openOnProvider')}
              </a>
            )}
            {!showChanges && (
              <>
                <Markdown text={pullRequest.description} />
                <ForgeRequestDiscussion model={model} />
              </>
            )}
            {(showChanges || pullRequest.revision) && (
              <BitbucketChanges model={model.bitbucketReview} />
            )}
          </MarkdownBaseUrl.Provider>
        )}
      </div>
    );
  },
);
