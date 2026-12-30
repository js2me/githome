import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { ApprovalRulesVM } from '../../model/vm';
import { Picker } from './picker';

export function RuleEditor() {
  const model = useViewModel(ApprovalRulesVM);
  return (
    <fieldset
      class="grid min-w-0 gap-3"
      disabled={model.blocked || model.writing}
    >
      {model.pane === 'delete' ? (
        <>
          <p>{t('approvalRules.removeHint')}</p>
          <label class="gh-field">
            {t('approvalRules.confirmRemove', { name: model.selected?.name })}
            <input
              class="gh-input"
              required
              type="text"
              name="confirmation"
              autocomplete="off"
              spellcheck={false}
              value={model.confirmation}
              onInput={(event) =>
                model.set('confirmation', event.currentTarget.value)
              }
            />
          </label>
        </>
      ) : (
        <>
          <div class="approval-fields grid min-w-0 gap-3">
            <label class="gh-field">
              {t('approvalRules.name')}
              <input
                class="gh-input"
                required
                name="name"
                maxlength={1024}
                autocomplete="off"
                value={model.name}
                onInput={(event) =>
                  model.set('name', event.currentTarget.value)
                }
              />
            </label>
            <label class="gh-field">
              {t('approvalRules.required')}
              <input
                class="gh-input"
                required
                name="required"
                type="number"
                min={0}
                max={100}
                step={1}
                value={model.required}
                onInput={(event) =>
                  model.set('required', event.currentTarget.value)
                }
              />
            </label>
          </div>
          <Picker />
          {model.invalid && (
            <p class="gh-hint" role="status">
              {t(model.invalid)}
            </p>
          )}
          {model.needsConfirmation && (
            <label class="flex min-w-0 items-start gap-2">
              <input
                class="mt-0.5 size-4 shrink-0"
                type="checkbox"
                required
                name="confirm"
                checked={model.confirm}
                onChange={(event) => model.check(event.currentTarget.checked)}
              />
              {t('approvalRules.confirm')}
            </label>
          )}
        </>
      )}
    </fieldset>
  );
}
