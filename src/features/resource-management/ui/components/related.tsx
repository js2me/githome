import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import type { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare } from '@/shared/lib/solid/icons';
import {
  type Navigate,
  openRelatedRequests,
  type Related,
  relatedLink,
} from '../../model/navigation/related';

type Kind = 'issues' | 'closed' | 'merges';
export function RelatedLinks(
  props: Related & {
    navigate: Navigate;
    counts?: Partial<Record<Kind, number>>;
  },
) {
  const { globals } = useViewModel<WorkspaceVM>();
  const label = (kind: Kind) =>
    t(`resourceLabels.${kind}`) +
    (props.counts?.[kind] !== undefined ? ` · ${props.counts[kind]}` : '');
  return (
    <div class="gh-hint flex flex-wrap gap-x-3 gap-y-1">
      <For each={['issues', 'closed', 'merges'] as const}>
        {(kind) => (
          <Show
            when={
              kind === 'merges' &&
              !(props.filter === 'labels' && props.name.includes(','))
            }
            fallback={
              <Show when={relatedLink(props, kind)}>
                {(url) => (
                  <a
                    href={url()}
                    class="inline-flex items-center gap-1 text-brand-ink hover:underline"
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t('users.openInGitLab')}
                  >
                    {label(kind)}
                    <ArrowUpRightFromSquare
                      className="size-3 shrink-0"
                      aria-hidden="true"
                    />
                  </a>
                )}
              </Show>
            }
          >
            <button
              type="button"
              data-related-mrs
              class="cursor-pointer text-start text-brand-ink hover:underline"
              onClick={() =>
                openRelatedRequests(globals, props, props.navigate)
              }
            >
              {label(kind)}
            </button>
          </Show>
        )}
      </For>
    </div>
  );
}
