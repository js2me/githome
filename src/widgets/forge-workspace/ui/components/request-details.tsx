import { MrStateBadge } from '@/entities/gitlab-merge-requests';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { MarkdownBaseUrl } from '@/shared/ui/markdown/model/context';
import { Markdown } from '@/shared/ui/markdown/ui';
import type { ForgeWorkspaceVM } from '../../model/vm';
import { BitbucketChanges } from './bitbucket/changes';
import { ForgeQueryStatus } from './query-status';
import { ForgeRequestDiscussion } from './request-discussion';
import { ForgeTabs } from './tabs';
export const ForgeRequestDetails = ({ model }: { model: ForgeWorkspaceVM }) => {
  const pullRequest = derived(() => model.pullRequest.data);
  const webUrl = derived(
    () => pullRequest.value && parseWebUrl(pullRequest.value.webUrl),
  );
  return (
    <div class="grid min-w-0 gap-4">
      <ForgeQueryStatus query={model.pullRequest} />
      {pullRequest.value && (
        <MarkdownBaseUrl.Provider value={webUrl.value?.href}>
          <h1 class="break-words font-bold text-xl">
            #{pullRequest.value.number} {pullRequest.value.title}
          </h1>
          <p class="break-all text-fg-muted text-sm">
            {pullRequest.value.author?.name} · {pullRequest.value.sourceBranch}{' '}
            → {pullRequest.value.targetBranch}
          </p>
          {Boolean(pullRequest.value.revision) && (
            <div class="flex flex-wrap items-center gap-3">
              <MrStateBadge
                mergeRequest={{
                  state:
                    pullRequest.value.state === 'open'
                      ? 'opened'
                      : pullRequest.value.state,
                  draft: pullRequest.value.draft,
                }}
              />
              <ForgeTabs
                label={t('forge.pullRequests')}
                tabs={[
                  {
                    label: t('workbench.overview'),
                    active: !model.showChanges,
                    onSelect: () => model.setChangesView(false),
                  },
                  {
                    label: t('review.changes'),
                    active: model.showChanges,
                    onSelect: () => model.setChangesView(true),
                  },
                ]}
              />
            </div>
          )}
          {webUrl.value && (
            <a
              class="w-fit text-[var(--glass-accent)] underline"
              href={webUrl.value.href}
              target="_blank"
              rel="noreferrer"
            >
              {t('forge.openOnProvider')}
            </a>
          )}
          {!model.showChanges && (
            <>
              <Markdown text={pullRequest.value.description} />
              <ForgeRequestDiscussion model={model} />
            </>
          )}
          {(model.showChanges || pullRequest.value.revision) && (
            <BitbucketChanges model={model.bitbucketReview} />
          )}
        </MarkdownBaseUrl.Provider>
      )}
    </div>
  );
};
