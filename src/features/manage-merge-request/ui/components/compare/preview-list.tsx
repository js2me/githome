import { createSignal, For, Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import type { PreviewData } from '../../../model/compare/preview';
import { PreviewCommit } from './preview-commit';
import { PreviewFile } from './preview-file';

const batch = 25;

export function PreviewList(props: { data: PreviewData }) {
  const { files, commits, additions, deletions, partial } = props.data;
  const [changes, setChanges] = createSignal(!!files.length);
  const [limit, setLimit] = createSignal(batch);
  let list!: HTMLDivElement;
  const select = (files: boolean) => {
    if (files === changes()) return;
    setLimit(batch);
    setChanges(files);
    list.scrollTop = 0;
  };
  return (
    <>
      {partial && (
        <p role="status" class="mr-compare-message mr-compare-warning">
          {t('files.partialDiff')}
        </p>
      )}
      <Show
        when={files.length || commits.length}
        fallback={
          !partial && (
            <p role="status" class="mr-compare-message">
              {t('files.noChanges')}
            </p>
          )
        }
      >
        <div class="mr-compare-controls">
          <button
            type="button"
            aria-pressed={changes()}
            disabled={!files.length}
            onClick={() => select(true)}
          >
            {t('common.files')} <span>{props.data.fileCount}</span>
          </button>
          <button
            type="button"
            aria-pressed={!changes()}
            disabled={!commits.length}
            onClick={() => select(false)}
          >
            {t('analytics.commits')} <span>{props.data.commitCount}</span>
          </button>
          {!!(changes() && (additions || deletions)) && (
            <span class="mr-compare-stats">
              <span>+{additions}</span> <span>−{deletions}</span>
            </span>
          )}
        </div>
        <div class="mr-compare-list" ref={list}>
          <Show
            when={changes()}
            fallback={
              <ol>
                <For each={commits.slice(0, limit())}>
                  {(commit) => <PreviewCommit commit={commit} />}
                </For>
              </ol>
            }
          >
            <For each={files.slice(0, limit())}>
              {(file) => <PreviewFile file={file} />}
            </For>
          </Show>
          {(changes() ? files : commits).length > limit() && (
            <button
              type="button"
              class="gh-btn gh-btn-quiet gh-btn-sm w-full"
              onClick={() => setLimit((n) => n + batch)}
            >
              {t('home.showMore')}
            </button>
          )}
        </div>
      </Show>
    </>
  );
}
