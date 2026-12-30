import { useViewModel } from 'mobx-view-model-solid';
import { createUniqueId } from 'solid-js';
import { isPipelineField } from '@/shared/api/gitlab/endpoints/projects/edits/pipelines';
import { t } from '@/shared/lib/i18n';
import { hasToggle, type ToggleKey } from '../../../../model/features/fields';
import { ResourceVM } from '../../../../model/vm';

export function SettingToggle(props: {
  name: ToggleKey;
  disabledHint?: string;
  hint?: string;
  onChange?: (checked: boolean) => void;
}) {
  const model = useViewModel(ResourceVM);
  const initial = model.resource!;
  const id = createUniqueId();
  const key = props.name;
  const hint = () => props.disabledHint || props.hint;
  return (
    hasToggle(initial, key, model.access.edit) && (
      <div class="grid min-w-0 gap-1">
        {isPipelineField(key) && (
          <input
            type="hidden"
            name={`visible_${key}`}
            disabled={!!props.disabledHint}
            value="1"
          />
        )}
        <label
          class="resource-check"
          classList={{ 'text-fg-muted': !!props.disabledHint }}
        >
          <input
            name={key}
            type="checkbox"
            checked={initial[key] === true}
            disabled={!!props.disabledHint}
            aria-describedby={hint() ? id : undefined}
            onChange={(event) => props.onChange?.(event.currentTarget.checked)}
          />
          {t(`management.${key}`)}
        </label>
        {hint() && (
          <p id={id} class="gh-hint ms-6">
            {hint()}
          </p>
        )}
      </div>
    )
  );
}
