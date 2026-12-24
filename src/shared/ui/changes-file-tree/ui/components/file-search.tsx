import { Magnifier } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { ChangesFileTreeVM } from '../../model/vm';

export const FileSearch = observer(
  ({ model }: { model: ChangesFileTreeVM }) => (
    <label className="changes-file-tree__search">
      <Magnifier width={16} height={16} />
      <input
        className="changes-file-tree__search-input"
        placeholder={t('review.searchEGVue')}
        type="search"
        value={model.searchQuery}
        onChange={(event) => model.search(event.target.value)}
      />
    </label>
  ),
);
