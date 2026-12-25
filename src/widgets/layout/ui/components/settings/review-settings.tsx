import { For } from 'solid-js';
import { diffEngineOptions } from '@/shared/lib/diff/engines/options';
import {
  getDiffEngine,
  setDiffEngine,
} from '@/shared/lib/diff/engines/preference';
import { t } from '@/shared/lib/i18n';
import type { AppSettings } from '../../../model/app-settings';
import { ReviewFileGroupsSettings } from './review/file-groups/ui';
import { ReviewMessageEmojiPicker } from './review/message-emoji-picker';
export const ReviewSettings = ({ model }: { model: AppSettings }) => {
  return (
    <section aria-labelledby="settings-review">
      <h3 id="settings-review" class="mb-4 font-semibold text-lg">
        {t('review.review')}
      </h3>
      <label class="glass-panel mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-4">
        <span>
          <span class="block font-semibold text-sm">
            {t('settings.diffEngine')}
          </span>
          <span
            id="settings-diff-engine-description"
            class="mt-1 block text-fg-muted text-sm"
          >
            {t('settings.diffEngineDescription')}
          </span>
        </span>
        <select
          aria-label={t('settings.diffEngine')}
          aria-describedby="settings-diff-engine-description"
          class="glass-input h-10 max-w-full rounded-lg px-3 text-sm"
          value={getDiffEngine()}
          onChange={(event) => setDiffEngine(event.target.value)}
        >
          <For each={diffEngineOptions}>
            {({ id, label }) => <option value={id}>{t(label)}</option>}
          </For>
        </select>
      </label>
      <label class="glass-panel flex items-center justify-between gap-3 rounded-xl px-4 py-4">
        <span>
          <span class="block font-semibold text-sm">
            {t('settings.resolveOwnThreadsOnApproval')}
          </span>
          <span class="mt-1 block text-fg-muted text-sm">
            {t('settings.resolveOwnThreadsOnApprovalDescription')}
          </span>
        </span>
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-brand"
          checked={model.resolveOwnThreadsOnApproval}
          onChange={(event) =>
            model.setResolveOwnThreadsOnApproval(event.target.checked)
          }
        />
      </label>
      <label class="glass-panel mt-4 flex items-center justify-between gap-3 rounded-xl px-4 py-4">
        <span>
          <span class="block font-semibold text-sm">
            {t('settings.collapseRoutineDiscussionEvents')}
          </span>
          <span class="mt-1 block text-fg-muted text-sm">
            {t('settings.collapseRoutineDiscussionEventsDescription')}
          </span>
        </span>
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-brand"
          checked={model.collapseRoutineDiscussionEvents}
          onChange={(event) =>
            model.setCollapseRoutineDiscussionEvents(event.target.checked)
          }
        />
      </label>
      <label class="glass-panel mt-4 flex items-center justify-between gap-3 rounded-xl px-4 py-4">
        <span class="font-semibold text-sm">
          {t('settings.hideResolvedDiscussionThreads')}
        </span>
        <input
          type="checkbox"
          class="size-4 shrink-0 accent-brand"
          checked={model.hideResolvedDiscussionThreads}
          onChange={(event) =>
            model.setHideResolvedDiscussionThreads(event.target.checked)
          }
        />
      </label>
      <fieldset class="glass-panel mt-4 rounded-xl px-4 py-4">
        <legend class="sr-only">{t('settings.reviewSystemMessage')}</legend>
        <div aria-hidden="true" class="mb-2 font-semibold text-sm">
          {t('settings.reviewSystemMessage')}
        </div>
        <div class="flex items-center gap-2">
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
      </fieldset>
      <ReviewFileGroupsSettings />
    </section>
  );
};
