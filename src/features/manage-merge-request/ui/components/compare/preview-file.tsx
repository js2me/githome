import { createMemo, createSignal, For, Show } from 'solid-js';
import type { GitLabMergeRequestChangeDC } from '@/shared/api/gitlab/data-contracts';
import { getChangePatchStats } from '@/shared/lib/diff/parse-unified-diff';
import { getChangeFileStatus } from '@/shared/lib/file-tree/build-changes-tree';
import { t } from '@/shared/lib/i18n';
import { ChevronRight } from '@/shared/lib/solid/icons';
import { FileStatusIcon } from '@/shared/ui/changes-file-tree/ui/components/nodes/file-status-icon';
import { previewPath } from '../../../model/compare/preview';

const block = 200;

export function PreviewFile(props: { file: GitLabMergeRequestChangeDC }) {
  const file = props.file;
  const path = previewPath(file);
  const patch = typeof file.diff === 'string' ? file.diff : '';
  const stats = patch && getChangePatchStats(file);
  const mode =
    file.a_mode &&
    file.b_mode &&
    file.a_mode !== file.b_mode &&
    !file.deleted_file &&
    !file.new_file;
  const [open, setOpen] = createSignal(false);
  const [limit, setLimit] = createSignal(block);
  const lines = createMemo(() => {
    if (!open()) return [];
    const rows = patch.split('\n', limit() + 2);
    if (rows.at(-1) === '') rows.pop();
    return rows;
  });
  return (
    <details
      class="mr-compare-file"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <ChevronRight aria-hidden="true" />
        <FileStatusIcon status={getChangeFileStatus(file)} />
        <code class="mr-compare-path" title={path}>
          <bdi dir="ltr">{path}</bdi>
        </code>
        {stats && !!(stats.additions || stats.deletions) && (
          <span class="mr-compare-stats">
            <span>+{stats.additions}</span> <span>−{stats.deletions}</span>
          </span>
        )}
      </summary>
      <Show when={open()}>
        {mode && (
          <code class="mr-compare-message block">
            {file.a_mode} → {file.b_mode}
          </code>
        )}
        <Show
          when={patch}
          fallback={
            !mode && (
              <p class="mr-compare-message">
                {t(
                  file.too_large
                    ? 'files.previewTooLarge'
                    : 'mrManage.previewNoPatch',
                )}
              </p>
            )
          }
        >
          <pre aria-label={path}>
            <For each={lines().slice(0, limit())}>
              {(line) => (
                <span data-prefix={line.charAt(0)}>
                  {line}
                  {'\n'}
                </span>
              )}
            </For>
          </pre>
          {lines().length > limit() && (
            <button
              type="button"
              class="gh-btn gh-btn-quiet gh-btn-sm w-full"
              onClick={() => setLimit((n) => n + block)}
            >
              {t('home.showMore')}
            </button>
          )}
        </Show>
      </Show>
    </details>
  );
}
