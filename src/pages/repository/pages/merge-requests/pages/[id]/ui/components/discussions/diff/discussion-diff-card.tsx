import { createMemo, type JSX, Show } from 'solid-js';
import type { GitLabNotePositionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { Copy, FileCode } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import type { ThreadAvatarProps } from '@/shared/ui/git-diff/model/discussion-rows';
import { DiffFileCopyButton } from '@/shared/ui/git-diff/ui/components/file/diff-file-copy-button';
import { getDiscussionRawAnchor } from '../../../../model/discussions/diff-excerpt';
import type { DiscussionsProps } from '../../../../model/merge-request-discussions';
import { DiscussionDiffSnippet } from './discussion-diff-snippet';
export const DiscussionDiffCard = (
  props: Pick<DiscussionsProps, 'getDiffContext' | 'onOpenFile'> & {
    position: GitLabNotePositionDC;
    avatar: ThreadAvatarProps;
    threadUrl?: string;
    expandAction?: JSX.Element | null;
  },
) => {
  const context = createMemo(() => props.getDiffContext(props.position));

  const oldPath = () => context().change?.old_path || props.position.old_path;
  const newPath = () => context().change?.new_path || props.position.new_path;
  const path = () =>
    (context().change?.deleted_file || newPath() === '/dev/null'
      ? oldPath()
      : newPath()) || oldPath();
  const renamed = () =>
    oldPath() &&
    newPath() &&
    oldPath() !== newPath() &&
    oldPath() !== '/dev/null' &&
    newPath() !== '/dev/null' &&
    !context().change?.deleted_file &&
    !context().change?.new_file;
  const modeChanged = () => {
    const change = context().change;
    return change?.a_mode && change.b_mode && change.a_mode !== change.b_mode;
  };
  const canOpenFile = () =>
    context().change &&
    path() &&
    (!context().outdated || context().versionId !== undefined);
  const lineLabel = () => {
    const anchor = getDiscussionRawAnchor(props.position);
    if (!anchor) return;
    const { start, end } = anchor;
    return start === end
      ? t('discussion.line', { line: start })
      : t('discussion.lineRange', { start, end });
  };

  return (
    <section class="mr-discussion-diff" aria-busy={context().loading}>
      <div class="mr-discussion-diff-head">
        <div class="mr-discussion-diff-file">
          <FileCode
            className="mr-discussion-diff-icon size-4 shrink-0"
            aria-hidden="true"
          />
          <code class="mr-discussion-diff-path">
            {renamed()
              ? `${oldPath()} → ${newPath()}`
              : path() || t('review.file')}
          </code>
        </div>
        {path() && (
          <DiffFileCopyButton
            compact
            getValue={() => path()!}
            icon={<Copy aria-hidden="true" />}
            label={t('diff.copyPath')}
          />
        )}
        {modeChanged() && (
          <code class="mr-discussion-diff-mode">
            {context().change!.a_mode} → {context().change!.b_mode}
          </code>
        )}
        <Show when={lineLabel()}>
          {(label) => <span class="mr-discussion-diff-tag">{label()}</span>}
        </Show>
        {context().outdated && (
          <span class="mr-discussion-diff-tag" data-outdated>
            {t('discussion.olderDiff')}
          </span>
        )}
        {canOpenFile() && (
          <button
            class="mr-discussion-file-link"
            type="button"
            onClick={() =>
              props.onOpenFile(path()!, context().versionId ?? null)
            }
          >
            {t('discussion.viewInChanges')}
          </button>
        )}
      </div>

      <div
        class={
          props.expandAction && context().lines.length
            ? 'mr-discussion-preview'
            : undefined
        }
      >
        {context().lines.length ? (
          <DiscussionDiffSnippet
            path={path() ?? ''}
            lines={context().lines}
            avatar={props.avatar}
            compact={Boolean(props.expandAction)}
          />
        ) : (
          <div class="mr-discussion-diff-message">
            <p>
              {t(
                context().loading
                  ? 'diff.loadingDiff'
                  : 'discussion.diffUnavailable',
              )}
            </p>
            {!context().loading && props.threadUrl && (
              <CopyButton
                className="mr-discussion-file-link inline-flex items-center gap-1.5"
                value={props.threadUrl}
              />
            )}
          </div>
        )}
        {context().lines.length > 0 && props.expandAction}
      </div>
      {!context().lines.length && props.expandAction && (
        <div class="mr-discussion-preview">{props.expandAction}</div>
      )}
    </section>
  );
};
