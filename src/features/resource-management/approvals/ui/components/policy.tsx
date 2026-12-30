import { useViewModel } from 'mobx-view-model-solid';
import { For, Show } from 'solid-js';
import {
  type Lock as LockReason,
  switches,
} from '@/shared/api/gitlab/endpoints/projects/approvals/settings';
import { t } from '@/shared/lib/i18n';
import { Lock } from '@/shared/lib/solid/icons';
import { ApprovalSettingsVM } from '../../model/vm';

const lockLabel = (value: LockReason) => t(`approvalDefaults.lock_${value}`);

export function Policy() {
  const model = useViewModel(ApprovalSettingsVM);
  const policy = () => model.report!.policy;
  const modes = model.group
    ? (['all', 'keep'] as const)
    : (['all', 'owners', 'keep'] as const);
  const pushLock = () =>
    policy().retain_approvals_on_push.lock ??
    (!model.group ? policy().selective_code_owner_removals.lock : undefined);
  return (
    <div class="grid min-w-0 gap-4">
      {model.group && (
        <p class="gh-hint">{t('approvalDefaults.groupImpact')}</p>
      )}
      <fieldset class="grid min-w-0 gap-3">
        <legend class="mb-2.5 font-semibold">
          {t('approvalDefaults.access')}
        </legend>
        <For each={switches}>
          {(key) => (
            <label class="resource-check">
              <input
                type="checkbox"
                name={key}
                checked={model.checked(key) === true}
                ref={(element) => {
                  element.indeterminate = model.checked(key) == null;
                }}
                disabled={!model.writable || !!policy()[key].lock}
                onChange={(event) =>
                  model.toggle(key, event.currentTarget.checked)
                }
              />
              <span class="grid min-w-0 gap-1">
                {t(`approvalDefaults.${key}`)}
                <Show when={policy()[key].lock}>
                  {(lock) => (
                    <span class="gh-hint flex items-center gap-1">
                      <Lock className="size-3 shrink-0" aria-hidden="true" />
                      {lockLabel(lock())}
                    </span>
                  )}
                </Show>
              </span>
            </label>
          )}
        </For>
      </fieldset>
      <div class="border-border-subtle border-t pt-3">
        <fieldset class="grid min-w-0 gap-2.5">
          <legend class="mb-2.5 font-semibold">
            {t('approvalDefaults.push')}
          </legend>
          <For each={modes}>
            {(mode) => (
              <label class="resource-check">
                <input
                  type="radio"
                  name="approval-reset"
                  value={mode}
                  checked={model.reset === mode}
                  disabled={!model.writable || !model.canReset(mode)}
                  onChange={() => model.chooseReset(mode)}
                />
                {t(`approvalDefaults.${mode}`)}
              </label>
            )}
          </For>
          <Show when={pushLock()}>
            {(lock) => (
              <p class="gh-hint ms-6 flex items-center gap-1">
                <Lock className="size-3 shrink-0" aria-hidden="true" />
                {lockLabel(lock())}
              </p>
            )}
          </Show>
        </fieldset>
      </div>
    </div>
  );
}
