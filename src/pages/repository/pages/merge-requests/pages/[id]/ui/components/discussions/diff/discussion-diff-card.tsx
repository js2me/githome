import { Copy, FileCode } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import type { ReactElement } from 'react';
import type { GitLabNotePositionDC } from '@/shared/api/gitlab';
import { t } from '@/shared/lib/i18n';
import type { ThreadAvatarProps } from '@/shared/ui/git-diff/model/discussion-rows';
import { DiffFileCopyButton } from '@/shared/ui/git-diff/ui/components/file/diff-file-copy-button';
import { getDiscussionRawAnchor } from '../../../../model/discussions/diff-excerpt';
import type { DiscussionsProps } from '../../../../model/merge-request-discussions';
import { DiscussionDiffSnippet } from './discussion-diff-snippet';

export const DiscussionDiffCard = observer(
  ({
    position,
    avatar,
    threadUrl,
    getDiffContext,
    onOpenFile,
    expandAction,
  }: Pick<DiscussionsProps, 'getDiffContext' | 'onOpenFile'> & {
    position: GitLabNotePositionDC;
    avatar: ThreadAvatarProps;
    threadUrl?: string;
    expandAction?: ReactElement | null;
  }) => {
    const { change, lines, loading, outdated, versionId } =
      getDiffContext(position);
    const anchor = getDiscussionRawAnchor(position);
    const oldPath = change?.old_path || position.old_path;
    const newPath = change?.new_path || position.new_path;
    const path =
      (change?.deleted_file || newPath === '/dev/null' ? oldPath : newPath) ||
      oldPath;
    const renamed =
      oldPath &&
      newPath &&
      oldPath !== newPath &&
      oldPath !== '/dev/null' &&
      newPath !== '/dev/null' &&
      !change?.deleted_file &&
      !change?.new_file;
    const modeChanged =
      change?.a_mode && change.b_mode && change.a_mode !== change.b_mode;
    const canOpenFile =
      change && path && (!outdated || versionId !== undefined);
    const lineLabel =
      anchor &&
      (anchor.start === anchor.end
        ? t('discussion.line', { line: anchor.start })
        : t('discussion.lineRange', { start: anchor.start, end: anchor.end }));

    const preview = lines.length ? (
      <DiscussionDiffSnippet
        path={path ?? ''}
        lines={lines}
        avatar={avatar}
        compact={Boolean(expandAction)}
      />
    ) : (
      <div className="mr-discussion-diff-message">
        <p>{t(loading ? 'diff.loadingDiff' : 'discussion.diffUnavailable')}</p>
        {!loading && threadUrl && (
          <a
            className="mr-discussion-file-link"
            href={threadUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t('common.openInGitLab')}
          </a>
        )}
      </div>
    );

    return (
      <section className="mr-discussion-diff" aria-busy={loading}>
        <div className="mr-discussion-diff-head">
          <div className="mr-discussion-diff-file">
            <FileCode
              className="mr-discussion-diff-icon size-4 shrink-0"
              aria-hidden
            />
            <code className="mr-discussion-diff-path">
              {renamed ? `${oldPath} → ${newPath}` : path || t('review.file')}
            </code>
          </div>
          {path && (
            <DiffFileCopyButton
              compact
              getValue={() => path}
              icon={<Copy aria-hidden />}
              label={t('diff.copyPath')}
            />
          )}
          {modeChanged && (
            <code className="mr-discussion-diff-mode">
              {change.a_mode} → {change.b_mode}
            </code>
          )}
          {lineLabel && (
            <span className="mr-discussion-diff-tag">{lineLabel}</span>
          )}
          {outdated && (
            <span className="mr-discussion-diff-tag" data-outdated>
              {t('discussion.olderDiff')}
            </span>
          )}
          {canOpenFile && (
            <button
              className="mr-discussion-file-link"
              type="button"
              onClick={() => onOpenFile(path, versionId ?? null)}
            >
              {t('discussion.viewInChanges')}
            </button>
          )}
        </div>

        <div
          className={
            expandAction && lines.length ? 'mr-discussion-preview' : undefined
          }
        >
          {preview}
          {lines.length > 0 && expandAction}
        </div>
        {!lines.length && expandAction && (
          <div className="mr-discussion-preview">{expandAction}</div>
        )}
      </section>
    );
  },
);
