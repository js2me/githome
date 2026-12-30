import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare } from '@/shared/lib/solid/icons';

export function PatchFeedback(props: { busy: boolean; fallback?: string }) {
  return (
    <>
      {props.busy && (
        <span role="status" class="text-fg-muted text-xs">
          {t('patchExport.preparing')}
        </span>
      )}
      <Show when={props.fallback}>
        {(url) => (
          <span
            role="alert"
            class="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-xs"
          >
            <span class="gh-error">{t('patchExport.failed')}</span>
            <a
              class="inline-flex items-center gap-1 font-medium text-[var(--glass-accent)] underline"
              data-patch-fallback
              href={url()}
              target="_blank"
              rel="noreferrer noopener"
            >
              {t('patchExport.gitlab')}
              <ArrowUpRightFromSquare className="size-3" aria-hidden="true" />
            </a>
          </span>
        )}
      </Show>
    </>
  );
}
