import { createMemo, Show } from 'solid-js';
import { MrStateBadge } from '@/entities/gitlab-merge-requests/ui/components/mr-state-badge';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { MarkdownBaseUrl } from '@/shared/ui/markdown/model/context';
import { Markdown } from '@/shared/ui/markdown/ui';
import type { ForgeWorkspaceVM } from '../../model/vm';
import { BitbucketChanges } from './bitbucket/changes';
import { ForgeQueryStatus } from './query-status';
import { ForgeRequestDiscussion } from './request-discussion';
import { ForgeTabs } from './tabs';
export const ForgeRequestDetails = ({ model }: { model: ForgeWorkspaceVM }) => {
  const webUrl = createMemo(
    () => model.pullRequest.data && parseWebUrl(model.pullRequest.data.webUrl),
  );
  return (
    <div class="grid min-w-0 gap-4">
      <ForgeQueryStatus query={model.pullRequest} />
      {model.pullRequest.data && (
        <MarkdownBaseUrl.Provider value={webUrl()?.href}>
          <h1 class="break-words font-bold text-xl">
            #{model.pullRequest.data.number} {model.pullRequest.data.title}
          </h1>
          <p class="break-all text-fg-muted text-sm">
            {model.pullRequest.data.author?.name} ·{' '}
            {model.pullRequest.data.sourceBranch} →{' '}
            {model.pullRequest.data.targetBranch}
          </p>
          {Boolean(model.pullRequest.data.revision) && (
            <div class="flex flex-wrap items-center gap-3">
              <MrStateBadge
                mergeRequest={{
                  state:
                    model.pullRequest.data.state === 'open'
                      ? 'opened'
                      : model.pullRequest.data.state,
                  draft: model.pullRequest.data.draft,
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
          <Show when={webUrl()}>
            {(url) => (
              <a
                class="w-fit text-[var(--glass-accent)] underline"
                href={url().href}
                target="_blank"
                rel="noreferrer"
              >
                {t('forge.openOnProvider')}
              </a>
            )}
          </Show>
          {!model.showChanges && (
            <>
              <Markdown text={model.pullRequest.data.description} />
              <ForgeRequestDiscussion model={model} />
            </>
          )}
          {(model.showChanges || model.pullRequest.data.revision) && (
            <BitbucketChanges model={model.bitbucketReview} />
          )}
        </MarkdownBaseUrl.Provider>
      )}
    </div>
  );
};
