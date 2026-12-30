import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import {
  type GroupToggle,
  groupToggleAvailable,
} from '../../../../model/features/group';
import { ResourceVM } from '../../../../model/vm';

export function GroupToggleField(props: { name: GroupToggle }) {
  const initial = useViewModel(ResourceVM).resource!;
  const key = props.name;
  return (
    groupToggleAvailable(initial, key) && (
      <label class="resource-check">
        <input type="hidden" name={`visible_${key}`} value="1" />
        <input type="checkbox" name={key} checked={initial[key]} />
        {t(`groupPolicy.${key}`)}
      </label>
    )
  );
}
