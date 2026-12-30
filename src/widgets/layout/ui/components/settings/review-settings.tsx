import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { diffEngineOptions } from '@/shared/lib/diff/engines/options';
import {
  getDiffEngine,
  setDiffEngine,
} from '@/shared/lib/diff/engines/preference';
import { t } from '@/shared/lib/i18n';
import { LayoutVM } from '../../../model/vm';
import { ReviewFileGroupsSettings } from './review/file-groups/ui';
import { ReviewMessageFields } from './review/message-fields';
export const ReviewSettings = () => {
  const model = useViewModel(LayoutVM).appSettings;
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
      <label class="glass-panel mb-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-4">
        <span>
          <span class="block font-semibold text-sm">
            {t('reviewPaging.preference')}
          </span>
          <span class="mt-1 block text-fg-muted text-sm">
            {t('reviewPaging.help')}
          </span>
        </span>
        <input
          type="checkbox"
          data-review-one-file
          class="size-4 shrink-0 accent-brand"
          checked={model.reviewOneFile}
          onChange={(event) =>
            model.setReviewOneFile(event.currentTarget.checked)
          }
        />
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
      <fieldset
        class="glass-panel mt-4 min-w-0 rounded-xl px-4 py-4"
        data-review-privacy
      >
        <legend class="sr-only">
          {t(
            model.reviewAccount
              ? 'reviewPrivacy.title'
              : 'settings.reviewSystemMessage',
          )}
        </legend>
        {model.reviewAccount ? (
          <>
            <label class="flex min-w-0 cursor-pointer items-center justify-between gap-3">
              <span class="min-w-0">
                <span class="block font-semibold text-sm">
                  {t('reviewPrivacy.title')}
                </span>
                <span class="mt-1 block break-all text-fg-muted text-xs">
                  {model.reviewAccount}
                </span>
              </span>
              <input
                type="checkbox"
                class="size-4 shrink-0 accent-brand"
                data-gitlab-review-sync
                aria-describedby="review-sync-explanation"
                checked={model.reviewSync}
                onChange={(event) => {
                  event.currentTarget.checked = model.setReviewSync(
                    event.currentTarget.checked,
                  );
                }}
              />
            </label>
            <div
              id="review-sync-explanation"
              class="mt-2 grid gap-1 text-[13px] text-fg-muted"
            >
              <p>
                {t(
                  model.reviewSync
                    ? 'reviewPrivacy.synced'
                    : 'reviewPrivacy.local',
                )}
              </p>
              <p>{t('reviewPrivacy.visible')}</p>
              {model.reviewSyncError && (
                <p class="gh-error" role="alert">
                  {t('reviewPrivacy.settingsError')}
                </p>
              )}
            </div>
            <details
              open={model.reviewSync}
              class="mt-3 border-border-default border-t pt-2"
            >
              <summary class="cursor-pointer font-semibold text-sm">
                {t('settings.reviewSystemMessage')}
              </summary>
              <ReviewMessageFields />
            </details>
          </>
        ) : (
          <>
            <div aria-hidden="true" class="font-semibold text-sm">
              {t('settings.reviewSystemMessage')}
            </div>
            <ReviewMessageFields />
          </>
        )}
      </fieldset>
      <ReviewFileGroupsSettings />
    </section>
  );
};
