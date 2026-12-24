import { t } from '@/shared/lib/i18n';
import { Paperclip, Xmark } from '@/shared/lib/solid/icons';
import { GitlabCommentEditor } from '@/shared/ui/gitlab-comment-editor/ui';
import { AI_MEDIA_ACCEPT } from '../../model/media';
import type { AiDiscussionThread } from '../../model/thread';
export const aiThreadButton =
  'glass-control cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-60';
export const AiThreadCompose = (_props: {
  thread: AiDiscussionThread;
  focus?: boolean;
  onSubmit: () => void;
}) => {
  return (
    <form
      class="flex flex-col items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        _props.onSubmit();
      }}
    >
      <GitlabCommentEditor
        onTextareaRef={_props.focus ? _props.thread.focusQuestion : undefined}
        wrapperClassName="w-full"
        aria-label={t('ai.question')}
        placeholder={t('ai.question')}
        rows={2}
        maxLength={8000}
        value={_props.thread.draft}
        onChange={_props.thread.setDraft}
        localAttachments={{
          label: t('ai.mediaAttach'),
          accept: AI_MEDIA_ACCEPT,
          onSelect: _props.thread.addMedia,
        }}
        onKeyDown={(event) => {
          if (
            event.key !== 'Enter' ||
            (!event.ctrlKey && !event.metaKey) ||
            event.isComposing
          )
            return;
          event.preventDefault();
          if (!event.repeat) _props.onSubmit();
        }}
        footer={
          _props.thread.media.length > 0 && (
            <ul class="flex flex-wrap gap-2 px-3 pb-2.5">
              {_props.thread.media.map(({ id, file, previewUrl }) => (
                <li class="glass-control flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt=""
                      class="size-9 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <Paperclip
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span class="truncate" title={file.name}>
                    {file.name}
                  </span>
                  <button
                    type="button"
                    class="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded"
                    aria-label={t('ai.mediaRemove', {
                      name: file.name,
                    })}
                    onClick={() => _props.thread.removeMedia(id)}
                  >
                    <Xmark className="size-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      />
      {_props.thread.mediaError && (
        <p role="alert" class="text-red-700 dark:text-red-300">
          {t(
            _props.thread.mediaError === 'format'
              ? 'ai.mediaFormat'
              : _props.thread.mediaError === 'limit'
                ? 'ai.mediaLimit'
                : 'ai.mediaRead',
          )}
        </p>
      )}
      <button
        class="glass-primary cursor-pointer rounded-lg px-3.5 py-2 font-semibold text-[13px] disabled:cursor-not-allowed disabled:opacity-60"
        type="submit"
        disabled={!_props.thread.draft.trim() && !_props.thread.media.length}
      >
        {t('ai.send')}
      </button>
    </form>
  );
};
