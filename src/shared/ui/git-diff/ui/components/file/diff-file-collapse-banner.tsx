import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { ChevronDown } from '@/shared/lib/solid/icons';

const GENERATED_DOCS_URL =
  'https://docs.gitlab.com/ee/user/project/merge_requests/changes.html#collapse-generated-files';
const bannerClassName =
  'flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-b-lg bg-info-surface px-4 py-3 text-fg-default text-sm';
export const DiffFileCollapseBanner = (props: {
  change: GitLabMergeRequestChangeDC;
  isLoading: boolean;
  manual?: boolean;
  blocked?: boolean;
  error?: string | null;
  onCancel: () => void;
  onExpand: () => void;
}) => {
  return (
    <div
      class={bannerClassName}
      data-requested-patch={props.manual ? '' : undefined}
    >
      {props.error ? (
        <p role="alert" class="text-danger-fg">
          {props.error}
        </p>
      ) : (
        <p class="m-0">
          {props.change.too_large ? (
            t(
              props.manual
                ? 'reviewPatch.large'
                : 'diff.thisDiffIsTooLargeToDisplay',
            )
          ) : props.change.generated_file ? (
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
            t(
              props.manual
                ? 'reviewPatch.collapsed'
                : 'diff.theDiffForThisFileIsCollapsed',
            )
          )}
        </p>
      )}
      {!props.blocked && (!props.change.too_large || props.manual) && (
        <div class="flex flex-wrap items-center gap-2">
          <button
            class="glass-control inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 font-semibold text-xs disabled:cursor-wait"
            type="button"
            aria-busy={props.isLoading}
            disabled={props.isLoading}
            onClick={props.onExpand}
          >
            {props.isLoading ? (
              <span
                aria-hidden="true"
                class="size-3.5 rounded-full border border-current border-t-transparent motion-safe:animate-spin"
              />
            ) : (
              <ChevronDown aria-hidden="true" className="size-3.5" />
            )}
            {props.isLoading
              ? t('common.loading')
              : props.error
                ? t('common.retry')
                : props.change.too_large
                  ? t('reviewPatch.compare')
                  : props.manual
                    ? t('reviewPatch.load')
                    : t('diff.expandFile')}
          </button>
          {props.isLoading && props.manual && (
            <button
              class="glass-control h-8 rounded-md px-2.5 font-semibold text-xs"
              type="button"
              data-cancel-patch
              onClick={props.onCancel}
            >
              {t('common.cancel')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
