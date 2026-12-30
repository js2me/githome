import { useViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { ApprovalSettingsVM } from '../../../model/vm';
import { Branches } from './branches';
import { Approvers } from './picker';

export function RuleEditor() {
  const model = useViewModel(ApprovalSettingsVM);
  const draft = model.draft!;
  return (
    <div class="grid min-w-0 gap-4">
      <div class="grid min-w-0 gap-3 min-[560px]:grid-cols-[minmax(0,1fr)_13rem]">
        <label class="gh-field">
          {t('approvalRules.name')}
          <input
            class="gh-input"
            name="rule-name"
            required
            maxlength={1024}
            value={draft.name}
            autocomplete="off"
            onInput={(event) => draft.set('name', event.currentTarget.value)}
          />
        </label>
        <label class="gh-field">
          {t('approvalRules.required')}
          <input
            class="gh-input"
            type="number"
            min={0}
            max={100}
            required
            name="approvals_required"
            inputmode="numeric"
            value={draft.required}
            onInput={(event) =>
              draft.set('required', event.currentTarget.value)
            }
          />
        </label>
      </div>
      <Branches />
      <Approvers />
      <Show when={draft.dirty && draft.violation}>
        {(key) => (
          <p class="gh-hint" role="status">
            {t(key())}
          </p>
        )}
      </Show>
    </div>
  );
}
