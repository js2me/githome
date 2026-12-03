import { Paperclip, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { AI_MEDIA_ACCEPT } from '../../model/media';
import type { AiDiscussionThread } from '../../model/thread';

export const aiThreadButton =
  'glass-control cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60';

export const AiThreadCompose = observer(
  ({
    thread,
    focus,
    onSubmit,
  }: {
    thread: AiDiscussionThread;
    focus?: boolean;
    onSubmit: () => void;
  }) => (
    <form
      className="flex flex-col items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <GitlabCommentEditor
        onTextareaRef={focus ? thread.focusQuestion : undefined}
        wrapperClassName="w-full"
        aria-label={t('ai.question')}
        placeholder={t('ai.question')}
        rows={2}
        maxLength={8000}
        value={thread.draft}
        onChange={thread.setDraft}
        localAttachments={{
          label: t('ai.mediaAttach'),
          accept: AI_MEDIA_ACCEPT,
          onSelect: thread.addMedia,
        }}
        onKeyDown={(event) => {
          if (
            event.key !== 'Enter' ||
            (!event.ctrlKey && !event.metaKey) ||
            event.nativeEvent.isComposing
          )
            return;
          event.preventDefault();
          if (!event.repeat) onSubmit();
        }}
        footer={
          thread.media.length > 0 && (
            <ul className="flex flex-wrap gap-2 px-3 pb-2.5">
              {thread.media.map(({ id, file, previewUrl }) => (
                <li
                  className="glass-control flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs"
                  key={id}
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt=""
                      className="size-9 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <Paperclip className="size-3.5 shrink-0" aria-hidden />
                  )}
                  <span className="truncate" title={file.name}>
                    {file.name}
                  </span>
                  <button
                    type="button"
                    className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded"
                    aria-label={t('ai.mediaRemove', { name: file.name })}
                    onClick={() => thread.removeMedia(id)}
                  >
                    <Xmark className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      />
      {thread.mediaError && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {t(
            thread.mediaError === 'format'
              ? 'ai.mediaFormat'
              : thread.mediaError === 'limit'
                ? 'ai.mediaLimit'
                : 'ai.mediaRead',
          )}
        </p>
      )}
      <button
        className="glass-primary cursor-pointer rounded-lg px-3.5 py-2 font-semibold text-[13px] disabled:cursor-not-allowed disabled:opacity-60"
        type="submit"
        disabled={!thread.draft.trim() && !thread.media.length}
      >
        {t('ai.send')}
      </button>
    </form>
  ),
);
