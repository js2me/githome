import { Show } from 'solid-js';
import { cva } from 'yummies/css';
import { cn } from '@/shared/lib/cn';
import { getDiffFileHeaderRowId } from '@/shared/lib/diff/diff-search';
import { t } from '@/shared/lib/i18n';
import { ACCOUNT_QUERY } from '@/shared/lib/navigation/account-location';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  ArrowUpRightFromSquare,
  Check,
  Comment,
  LayoutSplitColumns,
} from '@/shared/lib/solid/icons';
import { AiAgentIcon } from '@/shared/ui/ai-agent-icon/ui';
import { ReviewFileButton } from '@/shared/ui/review-file-button/ui';
import { Link } from '@/shared/ui/route-link/ui';
import { DiffAiThread } from '../../../ai/ui/components/thread';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffThreadRow } from '../diff-rows/discussions/diff-thread-row';
import { useRowSearchHighlight } from '../diff-search/diff-search-context';
import { SearchHighlightedText } from '../diff-search/search-highlighted-text';
import { CopyContentIcon } from '../icons/copy-content-icon';
import { CopyNameIcon } from '../icons/copy-name-icon';
import { CopyPathIcon } from '../icons/copy-path-icon';
import { FileViewToggle } from '../paging/file-view-toggle';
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
export const GitDiffFileCard = ({ model }: { model: FileGitDiff }) => {
  const isExpanded = () =>
    model.content.isFileExpanded && !model.content.isContentCollapsed;
  const toggleLabel = () =>
    t(isExpanded() ? 'diff.collapseFile' : 'diff.expandFile');

  const headerSearchHighlight = useRowSearchHighlight(() =>
    getDiffFileHeaderRowId(model.meta.fileKey),
  );
  const fileNameStart = () => model.meta.searchFilePath.lastIndexOf('/') + 1;
  return (
    <>
      <div
        class="contents"
        ref={(element) => bindElement(element, () => model.viewport.attachCard)}
        aria-hidden="true"
      />
      <header class="git-diff-file-header sticky top-0 z-20 flex flex-wrap items-center gap-2.5 rounded-t-lg border-[var(--diff-border)] border-b bg-[var(--diff-header-bg)] px-3.5 py-2.5 sm:flex-nowrap">
        <button
          class="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--color-fg-subtle)] transition hover:bg-[var(--color-accent-emphasis-hover)] dark:text-[var(--color-fg-muted)] dark:hover:bg-[var(--color-canvas-muted)]"
          type="button"
          title={toggleLabel()}
          aria-label={toggleLabel()}
          aria-expanded={isExpanded()}
          disabled={model.content.expansionBlocked}
          onClick={model.content.toggleFileExpanded}
        >
          <svg
            aria-hidden="true"
            class={cn(
              'h-3.5 w-3.5 transition-transform',
              isExpanded() && 'rotate-90',
            )}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M6 4l4 4-4 4" />
          </svg>
        </button>
        <div class="git-diff-file-path flex min-w-0 flex-1 items-center gap-0.5">
          {model.parent.payload.fileReview && (
            <span class="git-diff-file-reviewed-mark" aria-hidden="true">
              <Check className="size-3.5" />
            </span>
          )}
          <span
            class="git-diff-file-label min-w-0 truncate font-mono text-[13px] text-[var(--diff-code-text)]"
            title={model.meta.searchFilePath}
          >
            {headerSearchHighlight().ranges.length > 0 ? (
              <SearchHighlightedText
                text={model.meta.searchFilePath}
                ranges={headerSearchHighlight().ranges}
                activeRange={headerSearchHighlight().activeRange}
              />
            ) : (
              <>
                <span class="git-diff-file-dir">
                  {model.meta.searchFilePath.slice(0, fileNameStart())}
                </span>
                <span class="git-diff-file-name">
                  {model.meta.searchFilePath.slice(fileNameStart())}
                </span>
              </>
            )}
          </span>
          <div class="flex min-h-5 min-w-10 shrink-0 items-center">
            <DiffFileCopyButton
              compact
              label={t('diff.copyPath')}
              icon={<CopyPathIcon />}
              getValue={() => model.meta.filePath}
            />
            <DiffFileCopyButton
              compact
              label={t('diff.copyName')}
              icon={<CopyNameIcon />}
              getValue={() => getFileNameFromPath(model.meta.filePath)}
            />
          </div>
        </div>

        <div class="git-diff-file-meta">
          {model.meta.change.localGroup && (
            <span class="shrink-0 text-fg-muted text-xs">
              {t(`localCopies.${model.meta.change.localGroup}`)}
            </span>
          )}
          {Math.max(model.meta.additions, model.meta.deletions) > 0 && (
            <span class="flex shrink-0 items-center gap-2 font-bold font-mono text-xs">
              {model.meta.additions > 0 && (
                <span class="text-[var(--diff-stats-added)]">
                  +{model.meta.additions}
                </span>
              )}
              {model.meta.deletions > 0 && (
                <span class="text-[var(--diff-stats-removed)]">
                  −{model.meta.deletions}
                </span>
              )}
            </span>
          )}

          {model.meta.badge && (
            <span
              class={diffFileBadgeVariants({
                badge: model.meta.badge,
              })}
            >
              {model.meta.badge}
            </span>
          )}
        </div>

        <div class="git-diff-file-actions">
          <div class="flex shrink-0 items-center gap-1 sm:ml-2 sm:gap-2">
            <Show when={model.content.copyLabel} keyed>
              {(label) => (
                <DiffFileCopyButton
                  label={t(label)}
                  icon={<CopyContentIcon />}
                  getValue={model.content.copyFileContent}
                />
              )}
            </Show>
            {model.parent.pager.available && (
              <FileViewToggle fileKey={model.fileKey} />
            )}
            {!model.meta.isImage && (
              <button
                type="button"
                class="glass-control git-diff-split-toggle inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md"
                title={t('diff.sideBySide')}
                aria-label={t('diff.sideBySide')}
                aria-pressed={model.parent.sideBySide}
                onClick={model.parent.toggleSideBySide}
              >
                <LayoutSplitColumns className="size-4" aria-hidden="true" />
              </button>
            )}
            <Show when={getOpenInFilesHref(model)}>
              {(href) => (
                <Link
                  className={cn(
                    diffFileHeaderTextButtonVariants(),
                    'git-diff-file-action no-underline',
                  )}
                  href={href()}
                  title={t('diff.openFileInFiles')}
                >
                  <ArrowUpRightFromSquare
                    className="size-4 sm:hidden"
                    aria-hidden="true"
                  />
                  <span class="max-sm:sr-only">{t('diff.openInFiles')}</span>
                </Link>
              )}
            </Show>
          </div>

          <Show when={model.getReviewState()}>
            {(state) => <ReviewFileButton model={state()} />}
          </Show>

          {model.ai && !model.meta.isImage && (
            <button
              class={cn(
                diffFileHeaderTextButtonVariants(),
                'git-diff-file-action gap-1.5',
              )}
              type="button"
              title={t('ai.discuss')}
              aria-expanded={Boolean(model.ai.fileThread)}
              onClick={model.ai.toggleFile}
            >
              <AiAgentIcon
                className="size-4"
                active={model.ai.isFileThreadBusy}
              />
              <span class="max-sm:sr-only">{t('ai.discuss')}</span>
            </button>
          )}

          {model.parent.payload.canComment && (
            <button
              class={cn(
                diffFileHeaderTextButtonVariants(),
                'git-diff-file-action',
              )}
              type="button"
              title={t(
                model.comments.isFileCommentOpen
                  ? 'diff.hideComment'
                  : 'diff.fileComment',
              )}
              aria-expanded={model.comments.isFileCommentOpen}
              disabled={model.comments.review.blocked}
              onClick={model.comments.toggleFileCommentOpen}
            >
              <Comment className="size-4 sm:hidden" aria-hidden="true" />
              <span class="max-sm:sr-only">
                {t(
                  model.comments.isFileCommentOpen
                    ? 'diff.hideComment'
                    : 'diff.fileComment',
                )}
              </span>
            </button>
          )}
        </div>
      </header>

      <Show when={model.ai?.fileThread}>
        {(thread) => (
          <DiffAiThread
            thread={thread()}
            onClose={model.parent.aiDiscussions.close}
            onSubmit={() => void model.parent.aiDiscussions.submit(thread())}
          />
        )}
      </Show>

      {model.comments.isFileCommentOpen && (
        <FileCommentForm
          model={model}
          isSubmitting={model.parent.payload.isSubmittingComment}
          submitError={model.parent.payload.submitCommentError}
        />
      )}

      {model.meta.fileThreads.length > 0 && (
        <div class="border-slate-200 border-b dark:border-[var(--color-border-default)]">
          {model.meta.fileThreads.map((thread) => (
            <DiffThreadRow
              noteEdits={model.parent.noteEdits}
              draftReview={model.parent.payload.draftReview}
              replyDraft={model.parent.payload.replyDraft?.(
                thread.discussionId,
              )}
              thread={thread}
              versionHint={model.parent.payload.getThreadVersionHint?.(
                thread.discussionId,
                model.change,
              )}
              onResolveThread={model.parent.payload.onResolveThread}
              resolvingDiscussionId={model.parent.payload.resolvingDiscussionId}
              onReplyThread={
                model.parent.payload.onReplyThread
                  ? model.comments.replyToThread
                  : undefined
              }
              replyingDiscussionId={model.parent.payload.replyingDiscussionId}
              replyErrorDiscussionId={
                model.parent.payload.replyErrorDiscussionId
              }
              replyError={model.parent.payload.replyError}
              onClearReplyError={model.parent.payload.onClearReplyError}
              placement="file"
              currentUserId={model.parent.payload.currentUserId}
              onUpdateNote={model.parent.payload.onUpdateDiscussionNote}
              onDeleteNote={model.parent.payload.onDeleteDiscussionNote}
              updatingNoteKey={model.parent.payload.updatingNoteKey}
              deletingNoteKey={model.parent.payload.deletingNoteKey}
              updateNoteError={model.parent.payload.updateNoteError}
              deleteNoteErrorKey={model.parent.payload.deleteNoteErrorKey}
              deleteNoteError={model.parent.payload.deleteNoteError}
              onClearUpdateNoteError={
                model.parent.payload.onClearUpdateNoteError
              }
              onClearDeleteNoteError={
                model.parent.payload.onClearDeleteNoteError
              }
              markdownScope={model.parent.payload.markdownScope}
            />
          ))}
        </div>
      )}

      {model.content.localPatch && !model.content.isContentCollapsed && (
        <p
          data-local-patch
          class="border-info-border border-b bg-info-surface px-3 py-2 text-fg-muted text-xs"
        >
          {t(
            model.parent.payload.canComment
              ? 'reviewPatch.local'
              : 'reviewPatch.readOnly',
          )}
        </p>
      )}
      <DiffFileContent model={model} />
    </>
  );
};
