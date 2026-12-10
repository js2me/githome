import { observer } from 'mobx-react-lite';
import { diffEngineOptions } from '@/shared/lib/diff/engines/options';
import {
  getDiffEngine,
  setDiffEngine,
} from '@/shared/lib/diff/engines/preference';
import { t } from '@/shared/lib/i18n';
import type { AppSettings } from '../../../model/app-settings';
import { ReviewFileGroupsSettings } from './review/file-groups/ui';
import { ReviewMessageEmojiPicker } from './review/message-emoji-picker';

export const ReviewSettings = observer(({ model }: { model: AppSettings }) => (
  <section aria-labelledby="settings-review">
    <h3 id="settings-review" className="mb-4 font-semibold text-lg">
      {t('review.review')}
    </h3>
    <label className="glass-panel mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-4">
      <span>
        <span className="block font-semibold text-sm">
          {t('settings.diffEngine')}
        </span>
        <span
          id="settings-diff-engine-description"
          className="mt-1 block text-fg-muted text-sm"
        >
          {t('settings.diffEngineDescription')}
        </span>
      </span>
      <select
        aria-label={t('settings.diffEngine')}
        aria-describedby="settings-diff-engine-description"
        className="glass-input h-10 max-w-full rounded-lg px-3 text-sm"
        value={getDiffEngine()}
        onChange={(event) => setDiffEngine(event.target.value)}
      >
        {diffEngineOptions.map(({ id, label }) => (
          <option key={id} value={id}>
            {t(label)}
          </option>
        ))}
      </select>
    </label>
    <label className="glass-panel flex items-center justify-between gap-3 rounded-xl px-4 py-4">
      <span>
        <span className="block font-semibold text-sm">
          {t('settings.resolveOwnThreadsOnApproval')}
        </span>
        <span className="mt-1 block text-fg-muted text-sm">
          {t('settings.resolveOwnThreadsOnApprovalDescription')}
        </span>
      </span>
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-brand"
        checked={model.resolveOwnThreadsOnApproval}
        onChange={(event) =>
          model.setResolveOwnThreadsOnApproval(event.target.checked)
        }
      />
    </label>
    <label className="glass-panel mt-4 flex items-center justify-between gap-3 rounded-xl px-4 py-4">
      <span>
        <span className="block font-semibold text-sm">
          {t('settings.collapseRoutineDiscussionEvents')}
        </span>
        <span className="mt-1 block text-fg-muted text-sm">
          {t('settings.collapseRoutineDiscussionEventsDescription')}
        </span>
      </span>
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-brand"
        checked={model.collapseRoutineDiscussionEvents}
        onChange={(event) =>
          model.setCollapseRoutineDiscussionEvents(event.target.checked)
        }
      />
    </label>
    <label className="glass-panel mt-4 flex items-center justify-between gap-3 rounded-xl px-4 py-4">
      <span className="font-semibold text-sm">
        {t('settings.hideResolvedDiscussionThreads')}
      </span>
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-brand"
        checked={model.hideResolvedDiscussionThreads}
        onChange={(event) =>
          model.setHideResolvedDiscussionThreads(event.target.checked)
        }
      />
    </label>
    <fieldset className="glass-panel mt-4 rounded-xl px-4 py-4">
      <legend className="sr-only">{t('settings.reviewSystemMessage')}</legend>
      <div aria-hidden className="mb-2 font-semibold text-sm">
        {t('settings.reviewSystemMessage')}
      </div>
      <div className="flex items-center gap-2">
        <ReviewMessageEmojiPicker
          value={model.reviewMessageEmoji}
          onChange={model.setReviewMessageEmoji}
        />
        <input
          type="text"
          className="glass-input h-10 min-w-0 flex-1 rounded-lg px-3 text-sm"
          aria-label={t('settings.reviewSystemMessageText')}
          placeholder={t('settings.reviewSystemMessageText')}
          value={model.reviewMessageText}
          onChange={(event) => model.setReviewMessageText(event.target.value)}
        />
      </div>
      <p className="mt-2 text-fg-muted text-sm">
        {t('settings.reviewSystemMessageDescription')}
      </p>
    </fieldset>
    <ReviewFileGroupsSettings />
  </section>
));
