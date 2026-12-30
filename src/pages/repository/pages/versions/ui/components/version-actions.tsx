import { useViewModel } from 'mobx-view-model-solid';
import type {
  RepositoryRelease,
  RepositoryTag,
} from '@/shared/api/gitlab/endpoints/versions/contracts';
import { t } from '@/shared/lib/i18n';
import { EllipsisVertical } from '@/shared/lib/solid/icons';
import { VersionsPageVM } from '../../model/vm';

export function VersionActions(props: {
  item: RepositoryTag | RepositoryRelease;
}) {
  const model = useViewModel(VersionsPageVM);
  const name = () =>
    'tag_name' in props.item ? props.item.tag_name : props.item.name;
  return (
    <button
      type="button"
      class="gh-btn gh-btn-quiet gh-btn-sm gh-btn-icon ms-auto shrink-0"
      data-version-actions={name()}
      aria-haspopup="dialog"
      aria-label={t('versionActions.forTag', { name: name() })}
      title={t('versionActions.manage')}
      onClick={() => model.manage(props.item)}
    >
      <EllipsisVertical aria-hidden="true" />
    </button>
  );
}
