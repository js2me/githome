import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, Show } from 'solid-js';
import { MrStateBadge } from '@/entities/gitlab-merge-requests/ui/components/mr-state-badge';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import { t } from '@/shared/lib/i18n';
import { MarkdownBaseUrl } from '@/shared/ui/markdown/model/context';
import { Markdown } from '@/shared/ui/markdown/ui';
import { ForgeWorkspaceVM } from '../../model/vm';
import { BitbucketChanges } from './bitbucket/changes';
import { ForgeQueryStatus } from './query-status';
import { ForgeRequestDiscussion } from './request-discussion';
import { ForgeTabs } from './tabs';

const tabs = [
  [false, 'workbench.overview'],
  [true, 'review.changes'],
] as const;

export const ForgeRequestDetails = () => {
  const model = useViewModel(ForgeWorkspaceVM);

  return (
    <div class="grid min-w-0 gap-4">
      <ForgeQueryStatus query={model.pullRequest} />
      <Show when={model.pullRequest.data}>
        {(request) => {
          const webUrl = createMemo(() => parseWebUrl(request().webUrl));
          return (
            <MarkdownBaseUrl.Provider value={webUrl()?.href}>
              <h1 class="break-words font-bold text-xl">
                #{request().number} {request().title}
              </h1>
              <p class="break-all text-fg-muted text-sm">
                {request().author?.name} · {request().sourceBranch} →{' '}
                {request().targetBranch}
              </p>
              {Boolean(request().revision) && (
                <div class="flex flex-wrap items-center gap-3">
                  <MrStateBadge
                    mergeRequest={{
                      state:
                        request().state === 'open' ? 'opened' : request().state,
                      draft: request().draft,
                    }}
                  />
                  <ForgeTabs
                    label={t('forge.pullRequests')}
                    tabs={tabs}
                    value={model.showChanges}
                    onSelect={model.setChangesView}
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
                  <Markdown text={request().description} />
                  <ForgeRequestDiscussion />
                </>
              )}
              {(model.showChanges || request().revision) && (
                <BitbucketChanges model={model.bitbucketReview} />
              )}
            </MarkdownBaseUrl.Provider>
          );
        }}
      </Show>
    </div>
  );
};
