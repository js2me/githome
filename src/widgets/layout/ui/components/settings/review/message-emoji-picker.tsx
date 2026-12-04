import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { Popup } from '@/shared/ui/popup/ui';
import { ReviewMessageEmojiPickerVM } from '../../../../model/review/message-emoji-picker';

const choices = [
  '👀',
  '👁️',
  '🔍',
  '🧐',
  '👋',
  '✅',
  '☑️',
  '👍',
  '👌',
  '🙌',
  '👓',
  '🤓',
  '💬',
  '📝',
  '📌',
  '🔖',
  '🔎',
  '🧪',
  '💡',
  '🛠️',
  '🚀',
  '🎉',
  '❤️',
  '✨',
];

export const ReviewMessageEmojiPicker = withPropsViewModel(
  ReviewMessageEmojiPickerVM,
  ({ model }) => {
    const { value } = model.payload;
    const label = t('settings.reviewSystemMessageEmoji');

    return (
      <Popup isOpen={model.open} onClose={model.close} className="shrink-0">
        <Popup.Trigger>
          {(setRef) => (
            <button
              ref={(node) => {
                model.trigger(node);
                setRef(node);
              }}
              type="button"
              className="glass-control grid size-10 place-items-center rounded-lg text-lg"
              aria-label={`${label} (${value})`}
              aria-haspopup="dialog"
              aria-expanded={model.open}
              onClick={model.toggle}
            >
              {value}
            </button>
          )}
        </Popup.Trigger>
        <Popup.Panel
          ariaLabel={label}
          className="left-0 w-64 max-w-[calc(100vw-5rem)] p-3"
        >
          <div className="grid grid-cols-6 gap-1">
            {choices.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="glass-control aspect-square rounded-md text-base aria-pressed:bg-[var(--glass-selected)]"
                aria-pressed={emoji === value}
                onClick={() => model.select(emoji)}
              >
                {emoji}
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              model.submit();
            }}
          >
            <input
              type="text"
              className="glass-input h-8 min-w-0 flex-1 rounded-md px-2 text-sm"
              aria-label={t('settings.reviewSystemMessageCustomEmoji')}
              placeholder={t('settings.reviewSystemMessageCustomEmoji')}
              value={model.draft}
              onChange={(event) => model.setDraft(event.target.value)}
            />
            <button
              type="submit"
              disabled={!model.validDraft}
              className="glass-primary h-8 rounded-md px-2 text-sm"
            >
              {t('common.save')}
            </button>
          </form>
        </Popup.Panel>
      </Popup>
    );
  },
);
