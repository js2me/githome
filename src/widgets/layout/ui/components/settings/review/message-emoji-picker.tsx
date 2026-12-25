import { withPropsViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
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
    const label = () => t('settings.reviewSystemMessageEmoji');
    return (
      <Popup isOpen={model.open} onClose={model.close} className="shrink-0">
        <Popup.Trigger>
          {(setRef) => (
            <button
              ref={(element) =>
                bindElement(element, () => (node) => {
                  model.trigger(node);
                  setRef(node);
                })
              }
              type="button"
              class="glass-control grid size-10 place-items-center rounded-lg text-lg"
              aria-label={`${label()} (${model.payload.value})`}
              aria-haspopup="dialog"
              aria-expanded={model.open}
              onClick={model.toggle}
            >
              {model.payload.value}
            </button>
          )}
        </Popup.Trigger>
        <Popup.Panel
          ariaLabel={label()}
          className="left-0 w-64 max-w-[calc(100vw-5rem)] p-3"
        >
          <div class="grid grid-cols-6 gap-1">
            <For each={choices}>
              {(emoji) => (
                <button
                  type="button"
                  class="glass-control aspect-square rounded-md text-base aria-pressed:bg-[var(--glass-selected)]"
                  aria-pressed={emoji === model.payload.value}
                  onClick={() => model.select(emoji)}
                >
                  {emoji}
                </button>
              )}
            </For>
          </div>
          <form
            class="mt-2 flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              model.submit();
            }}
          >
            <input
              type="text"
              class="glass-input h-8 min-w-0 flex-1 rounded-md px-2 text-sm"
              aria-label={t('settings.reviewSystemMessageCustomEmoji')}
              placeholder={t('settings.reviewSystemMessageCustomEmoji')}
              value={model.draft}
              onInput={(event) => model.setDraft(event.target.value)}
            />
            <button
              type="submit"
              disabled={!model.validDraft}
              class="glass-primary h-8 rounded-md px-2 text-sm"
            >
              {t('common.save')}
            </button>
          </form>
        </Popup.Panel>
      </Popup>
    );
  },
);
