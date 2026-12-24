import type { JSX } from 'solid-js';
import type { GitLabNotePositionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Copy, FileCode } from '@/shared/lib/solid/icons';
import { CopyButton } from '@/shared/ui/copy-button/ui';
import type { ThreadAvatarProps } from '@/shared/ui/git-diff/model/discussion-rows';
import { DiffFileCopyButton } from '@/shared/ui/git-diff/ui/components/file/diff-file-copy-button';
import { getDiscussionRawAnchor } from '../../../../model/discussions/diff-excerpt';
import type { DiscussionsProps } from '../../../../model/merge-request-discussions';
import { DiscussionDiffSnippet } from './discussion-diff-snippet';
export const DiscussionDiffCard = (
  _props: Pick<DiscussionsProps, 'getDiffContext' | 'onOpenFile'> & {
    position: GitLabNotePositionDC;
    avatar: ThreadAvatarProps;
    threadUrl?: string;
    expandAction?: JSX.Element | null;
  },
) => {
  const _data = derived(() => _props.getDiffContext(_props.position));
  const anchor = derived(() => getDiscussionRawAnchor(_props.position));
  const oldPath = derived(
    () => _data.value.change?.old_path || _props.position.old_path,
  );
  const newPath = derived(
    () => _data.value.change?.new_path || _props.position.new_path,
  );
  const path = derived(
    () =>
      (_data.value.change?.deleted_file || newPath.value === '/dev/null'
        ? oldPath.value
        : newPath.value) || oldPath.value,
  );
  const renamed = derived(
    () =>
      oldPath.value &&
      newPath.value &&
      oldPath.value !== newPath.value &&
      oldPath.value !== '/dev/null' &&
      newPath.value !== '/dev/null' &&
      !_data.value.change?.deleted_file &&
      !_data.value.change?.new_file,
  );
  const modeChanged = derived(
    () =>
      _data.value.change?.a_mode &&
      _data.value.change.b_mode &&
      _data.value.change.a_mode !== _data.value.change.b_mode,
  );
  const canOpenFile = derived(
    () =>
      _data.value.change &&
      path.value &&
      (!_data.value.outdated || _data.value.versionId !== undefined),
  );
  const lineLabel = derived(
    () =>
      anchor.value &&
      (anchor.value.start === anchor.value.end
        ? t('discussion.line', {
            line: anchor.value.start,
          })
        : t('discussion.lineRange', {
            start: anchor.value.start,
            end: anchor.value.end,
          })),
  );
  const preview = derived(() =>
    _data.value.lines.length ? (
      <DiscussionDiffSnippet
        path={path.value ?? ''}
        lines={_data.value.lines}
        avatar={_props.avatar}
        compact={Boolean(_props.expandAction)}
      />
    ) : (
      <div class="mr-discussion-diff-message">
        <p>
          {t(
            _data.value.loading
              ? 'diff.loadingDiff'
              : 'discussion.diffUnavailable',
          )}
        </p>
        {!_data.value.loading && _props.threadUrl && (
          <CopyButton
            className="mr-discussion-file-link inline-flex items-center gap-1.5"
            value={_props.threadUrl}
          />
        )}
      </div>
    ),
  );
  return (
    <section class="mr-discussion-diff" aria-busy={_data.value.loading}>
      <div class="mr-discussion-diff-head">
        <div class="mr-discussion-diff-file">
          <FileCode
            className="mr-discussion-diff-icon size-4 shrink-0"
            aria-hidden="true"
          />
          <code class="mr-discussion-diff-path">
            {renamed.value
              ? `${oldPath.value} → ${newPath.value}`
              : path.value || t('review.file')}
          </code>
        </div>
        {path.value && (
          <DiffFileCopyButton
            compact
            getValue={() => path.value!}
            icon={<Copy aria-hidden="true" />}
            label={t('diff.copyPath')}
          />
        )}
        {modeChanged.value && (
          <code class="mr-discussion-diff-mode">
            {_data.value.change!.a_mode} → {_data.value.change!.b_mode}
          </code>
        )}
        {lineLabel.value && (
          <span class="mr-discussion-diff-tag">{lineLabel.value}</span>
        )}
        {_data.value.outdated && (
          <span class="mr-discussion-diff-tag" data-outdated>
            {t('discussion.olderDiff')}
          </span>
        )}
        {canOpenFile.value && (
          <button
            class="mr-discussion-file-link"
            type="button"
            onClick={() =>
              _props.onOpenFile(path.value!, _data.value.versionId ?? null)
            }
          >
            {t('discussion.viewInChanges')}
          </button>
        )}
      </div>

      <div
        class={
          _props.expandAction && _data.value.lines.length
            ? 'mr-discussion-preview'
            : undefined
        }
      >
        {preview.value}
        {_data.value.lines.length > 0 && _props.expandAction}
      </div>
      {!_data.value.lines.length && _props.expandAction && (
        <div class="mr-discussion-preview">{_props.expandAction}</div>
      )}
    </section>
  );
};
