import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { LayoutVM } from '../../../../model/vm';
import { ReviewMessageEmojiPicker } from './message-emoji-picker';

export const ReviewMessageFields = () => {
  const model = useViewModel(LayoutVM).appSettings;
  return (
    <>
      <div class="mt-2 flex items-center gap-2">
        <ReviewMessageEmojiPicker
          value={model.reviewMessageEmoji}
          onChange={model.setReviewMessageEmoji}
        />
        <input
          type="text"
          class="glass-input h-10 min-w-0 flex-1 rounded-lg px-3 text-sm"
          aria-label={t('settings.reviewSystemMessageText')}
          placeholder={t('settings.reviewSystemMessageText')}
          value={model.reviewMessageText}
          onInput={(event) => model.setReviewMessageText(event.target.value)}
        />
      </div>
      <p class="mt-2 text-fg-muted text-sm">
        {t('settings.reviewSystemMessageDescription')}
      </p>
    </>
  );
};
