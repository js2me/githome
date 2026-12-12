import {
  ArrowUpRightFromSquare,
  Check,
  Comment,
  LayoutSplitColumns,
} from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { Link } from 'mobx-route/react';
import { cva } from 'yummies/css';
import { cn } from '@/shared/lib/cn';
import { getDiffFileHeaderRowId } from '@/shared/lib/diff/diff-search';
import { t } from '@/shared/lib/i18n';
import { ACCOUNT_QUERY } from '@/shared/lib/navigation/account-location';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import { ReviewFileButton } from '@/shared/ui/review-file-button/ui';
import { DiffAiThread } from '../../../ai/ui/components/thread';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffThreadRow } from '../diff-rows';
import { SearchHighlightedText, useRowSearchHighlight } from '../diff-search';
import { CopyContentIcon } from '../icons/copy-content-icon';
import { CopyNameIcon } from '../icons/copy-name-icon';
import { CopyPathIcon } from '../icons/copy-path-icon';
import { DiffFileContent } from './diff-file-content';
import { DiffFileCopyButton } from './diff-file-copy-button';
import { FileCommentForm } from './file-comment-form';

const getFileNameFromPath = (path: string) => path.split('/').pop() ?? path;

const getOpenInFilesHref = ({ meta, parent: { payload } }: FileGitDiff) => {
  if (payload.openFileHref) return payload.openFileHref(meta.change);
  const { markdownScope, headBranch, mergeRequestIid, mergeRequestVersionId } =
    payload;
  if (!markdownScope?.projectId || !meta.fileRef || !meta.filePath) return null;

  const query = new URLSearchParams();
  if (markdownScope.connection)
    query.set(ACCOUNT_QUERY, markdownScope.connection.id);
  if (headBranch) {
    query.set('branch', headBranch);
  }
  query.set('commit', meta.fileRef);
  query.set('file', meta.filePath);
  if (mergeRequestIid !== undefined) {
    query.set('fromMr', String(mergeRequestIid));
    if (mergeRequestVersionId)
      query.set('fromMrVersion', String(mergeRequestVersionId));
  }
  return `/repository/${markdownScope.projectId}/files?${query.toString()}`;
};

const diffFileBadgeVariants = cva(
  'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase',
  {
    variants: {
      badge: {
        new: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
        deleted: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200',
        renamed:
          'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
      },
    },
  },
);

const diffFileHeaderTextButtonVariants = cva(
  'glass-control inline-flex h-7 items-center rounded-md px-2.5 text-xs font-semibold',
);

export const GitDiffFileCard = observer(({ model }: { model: FileGitDiff }) => {
  const {
    meta,
    content,
    comments,
    viewport,
    parent: { payload, sideBySide, toggleSideBySide },
  } = model;

  const {
    fileKey,
    badge,
    filePath,
    fileThreads,
    searchFilePath,
    additions,
    deletions,
  } = meta;

  const { isFileExpanded, isContentCollapsed } = content;
  const isExpanded = isFileExpanded && !isContentCollapsed;
  const toggleLabel = t(isExpanded ? 'diff.collapseFile' : 'diff.expandFile');

  const { isFileCommentOpen } = comments;
  const ai = model.ai;
  const aiThread = ai?.fileThread;

  const {
    canComment,
    onResolveThread,
    resolvingDiscussionId,
    onReplyThread,
    replyingDiscussionId,
    replyErrorDiscussionId,
    replyError,
    onClearReplyError,
    currentUserId,
    onUpdateDiscussionNote,
    onDeleteDiscussionNote,
    updatingNoteKey,
    deletingNoteKey,
    updateNoteError,
    deleteNoteErrorKey,
    deleteNoteError,
    onClearUpdateNoteError,
    onClearDeleteNoteError,
    isSubmittingComment,
    submitCommentError,
  } = payload;

  const reviewState = model.getReviewState();
  const openInFilesHref = getOpenInFilesHref(model);
  const headerRowId = getDiffFileHeaderRowId(fileKey);
  const headerSearchHighlight = useRowSearchHighlight(headerRowId);
  const fileNameStart = searchFilePath.lastIndexOf('/') + 1;

  return (
    <>
      <div className="contents" ref={viewport.attachCard} aria-hidden />
      <header className="git-diff-file-header sticky top-0 z-20 flex flex-wrap items-center gap-2.5 rounded-t-lg border-[var(--diff-border)] border-b bg-[var(--diff-header-bg)] px-3.5 py-2.5 sm:flex-nowrap">
        <button
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--color-fg-subtle)] transition hover:bg-[var(--color-accent-emphasis-hover)] dark:text-[var(--color-fg-muted)] dark:hover:bg-[var(--color-canvas-muted)]"
          type="button"
          title={toggleLabel}
          aria-label={toggleLabel}
          aria-expanded={isExpanded}
          onClick={content.toggleFileExpanded}
        >
          <svg
            aria-hidden="true"
            className={cn(
              'h-3.5 w-3.5 transition-transform',
              isExpanded && 'rotate-90',
            )}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 4l4 4-4 4" />
          </svg>
        </button>
        <div className="git-diff-file-path flex min-w-0 flex-1 items-center gap-0.5">
          {payload.fileReview && (
            <span className="git-diff-file-reviewed-mark" aria-hidden="true">
              <Check className="size-3.5" />
            </span>
          )}
          <span
            className="git-diff-file-label min-w-0 truncate font-mono text-[13px] text-[var(--diff-code-text)]"
            title={searchFilePath}
          >
            {headerSearchHighlight.ranges.length > 0 ? (
              <SearchHighlightedText
                text={searchFilePath}
                ranges={headerSearchHighlight.ranges}
                activeRange={headerSearchHighlight.activeRange}
              />
            ) : (
              <>
                <span className="git-diff-file-dir">
                  {searchFilePath.slice(0, fileNameStart)}
                </span>
                <span className="git-diff-file-name">
                  {searchFilePath.slice(fileNameStart)}
                </span>
              </>
            )}
          </span>
          <div className="flex min-h-5 min-w-10 shrink-0 items-center">
            <DiffFileCopyButton
              compact
              label={t('diff.copyPath')}
              icon={<CopyPathIcon />}
              getValue={() => filePath}
            />
            <DiffFileCopyButton
              compact
              label={t('diff.copyName')}
              icon={<CopyNameIcon />}
              getValue={() => getFileNameFromPath(filePath)}
            />
          </div>
        </div>

        <div className="git-diff-file-meta">
          {meta.change.localGroup && (
            <span className="shrink-0 text-fg-muted text-xs">
              {t(`localCopies.${meta.change.localGroup}`)}
            </span>
          )}
          {Math.max(additions, deletions) > 0 && (
            <span className="flex shrink-0 items-center gap-2 font-bold font-mono text-xs">
              {additions > 0 && (
                <span className="text-[var(--diff-stats-added)]">
                  +{additions}
                </span>
              )}
              {deletions > 0 && (
                <span className="text-[var(--diff-stats-removed)]">
                  −{deletions}
                </span>
              )}
            </span>
          )}

          {badge && (
            <span className={diffFileBadgeVariants({ badge })}>{badge}</span>
          )}
        </div>

        <div className="git-diff-file-actions">
          <div className="flex shrink-0 items-center gap-1 sm:ml-2 sm:gap-2">
            {!model.images && (
              <DiffFileCopyButton
                label={t('diff.copyContents')}
                icon={<CopyContentIcon />}
                getValue={content.copyFileContent}
              />
            )}
            {!meta.isImage && (
              <button
                type="button"
                className="glass-control git-diff-split-toggle inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md"
                title={t('diff.sideBySide')}
                aria-label={t('diff.sideBySide')}
                aria-pressed={sideBySide}
                onClick={toggleSideBySide}
              >
                <LayoutSplitColumns className="size-4" aria-hidden />
              </button>
            )}
            {openInFilesHref && (
              <Link
                className={cn(
                  diffFileHeaderTextButtonVariants(),
                  'git-diff-file-action no-underline',
                )}
                href={openInFilesHref}
                title={t('diff.openFileInFiles')}
              >
                <ArrowUpRightFromSquare
                  className="size-4 sm:hidden"
                  aria-hidden
                />
                <span className="max-sm:sr-only">{t('diff.openInFiles')}</span>
              </Link>
            )}
          </div>

          {reviewState && <ReviewFileButton model={reviewState} />}

          {ai && !meta.isImage && (
            <button
              className={cn(
                diffFileHeaderTextButtonVariants(),
                'git-diff-file-action gap-1.5',
              )}
              type="button"
              title={t('ai.discuss')}
              aria-expanded={Boolean(aiThread)}
              onClick={ai.toggleFile}
            >
              <AiAgentIcon className="size-4" active={ai.isFileThreadBusy} />
              <span className="max-sm:sr-only">{t('ai.discuss')}</span>
            </button>
          )}

          {canComment && (
            <button
              className={cn(
                diffFileHeaderTextButtonVariants(),
                'git-diff-file-action',
              )}
              type="button"
              title={t(
                isFileCommentOpen ? 'diff.hideComment' : 'diff.fileComment',
              )}
              aria-expanded={isFileCommentOpen}
              onClick={comments.toggleFileCommentOpen}
            >
              <Comment className="size-4 sm:hidden" aria-hidden />
              <span className="max-sm:sr-only">
                {t(isFileCommentOpen ? 'diff.hideComment' : 'diff.fileComment')}
              </span>
            </button>
          )}
        </div>
      </header>

      {aiThread && ai && (
        <DiffAiThread
          thread={aiThread}
          onClose={model.parent.aiDiscussions.close}
          onSubmit={() => void model.parent.aiDiscussions.submit(aiThread)}
        />
      )}

      {isFileCommentOpen && (
        <FileCommentForm
          model={model}
          isSubmitting={isSubmittingComment}
          submitError={submitCommentError}
        />
      )}

      {fileThreads.length > 0 && (
        <div className="border-slate-200 border-b dark:border-[var(--color-border-default)]">
          {fileThreads.map((thread) => (
            <DiffThreadRow
              key={`file-thread:${thread.discussionId}`}
              thread={thread}
              versionHint={payload.getThreadVersionHint?.(
                thread.discussionId,
                model.change,
              )}
              onResolveThread={onResolveThread}
              resolvingDiscussionId={resolvingDiscussionId}
              onReplyThread={onReplyThread ? comments.replyToThread : undefined}
              replyingDiscussionId={replyingDiscussionId}
              replyErrorDiscussionId={replyErrorDiscussionId}
              replyError={replyError}
              onClearReplyError={onClearReplyError}
              placement="file"
              currentUserId={currentUserId}
              onUpdateNote={onUpdateDiscussionNote}
              onDeleteNote={onDeleteDiscussionNote}
              updatingNoteKey={updatingNoteKey}
              deletingNoteKey={deletingNoteKey}
              updateNoteError={updateNoteError}
              deleteNoteErrorKey={deleteNoteErrorKey}
              deleteNoteError={deleteNoteError}
              onClearUpdateNoteError={onClearUpdateNoteError}
              onClearDeleteNoteError={onClearDeleteNoteError}
              markdownScope={payload.markdownScope}
            />
          ))}
        </div>
      )}

      <DiffFileContent model={model} />
    </>
  );
});
