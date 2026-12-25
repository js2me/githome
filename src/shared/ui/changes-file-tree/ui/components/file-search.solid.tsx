import magnifier from '@gravity-ui/icons/svgs/magnifier.svg?inline';
import { useViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import type { ChangesFileTreeVM } from '../../model/vm';
import { Icon } from './icon.solid';

export function FileSearch() {
  const model = useViewModel<ChangesFileTreeVM>();

  return (
    <label class="changes-file-tree__search">
      <Icon src={magnifier} />
      <input
        class="changes-file-tree__search-input"
        placeholder={t('review.searchEGVue')}
        type="search"
        value={model.searchQuery}
        onInput={(event) => model.search(event.currentTarget.value)}
      />
    </label>
  );
}
