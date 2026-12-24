import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { ChevronDown } from '@/shared/lib/solid/icons';

const GENERATED_DOCS_URL =
  'https://docs.gitlab.com/ee/user/project/merge_requests/changes.html#collapse-generated-files';
const bannerClassName =
  'flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-info-border border-b bg-info-surface px-4 py-3 text-fg-default text-sm';
export const DiffFileCollapseBanner = (_props: {
  change: GitLabMergeRequestChangeDC;
  isLoading: boolean;
  onExpand: () => void;
}) => {
  return (
    <>
      {(() => {
        if (_props.change.too_large) {
          return (
            <div class={bannerClassName}>
              <p class="m-0">{t('diff.thisDiffIsTooLargeToDisplay')}</p>
            </div>
          );
        }
        const message = _props.change.generated_file ? (
          <>
            {t('diff.generatedFilesAreCollapsedByDefaultTo')}{' '}
            <code class="rounded bg-canvas-subtle px-1 py-0.5 font-mono text-[13px]">
              .gitattributes
            </code>
            .{' '}
            <a
              class="text-fg-link hover:underline"
              href={GENERATED_DOCS_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              {t('diff.learnMore')}
            </a>
            .
          </>
        ) : (
          t('diff.theDiffForThisFileIsCollapsed')
        );
        return (
          <div class={bannerClassName}>
            <p class="m-0">{message}</p>
            <button
              class="glass-control inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 font-semibold text-xs disabled:cursor-wait"
              type="button"
              aria-busy={_props.isLoading}
              disabled={_props.isLoading}
              onClick={_props.onExpand}
            >
              {_props.isLoading ? (
                <span
                  aria-hidden="true"
                  class="size-3.5 rounded-full border border-current border-t-transparent motion-safe:animate-spin"
                />
              ) : (
                <ChevronDown aria-hidden="true" className="size-3.5" />
              )}
              {_props.isLoading ? t('common.loading') : t('diff.expandFile')}
            </button>
          </div>
        );
      })()}
    </>
  );
};
