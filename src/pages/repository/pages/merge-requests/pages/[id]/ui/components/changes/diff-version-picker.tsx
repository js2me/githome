import type { GitLabMergeRequestVersionDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
import { Select } from '@/shared/ui/select/ui';
import { getVersionLabel } from '../../../model/changes/diff-version-picker';
export function DiffVersionPicker(_props: {
  versions: GitLabMergeRequestVersionDC[];
  selectedVersionId: number | null;
  onSelectVersion: (id: number | null) => void;
  saved: boolean;
}) {
  const selectedIndex = derived(() =>
    Math.max(
      0,
      _props.versions.findIndex(({ id }) => id === _props.selectedVersionId),
    ),
  );
  const options = derived(() =>
    _props.versions.map((version, index) => ({
      id: String(version.id),
      label: getVersionLabel(version, index, _props.versions.length),
      selected: index === selectedIndex.value,
      onSelect: () => _props.onSelectVersion(index === 0 ? null : version.id),
    })),
  );
  return (
    <Select
      className="mr-version-select"
      size="s"
      menuAlign="start"
      menuLabel={
        _props.saved
          ? t('connection.savedDiff')
          : (options.value[selectedIndex.value]?.label ??
            t('review.latestVersion'))
      }
      options={options.value}
      disabled={options.value.length <= 1}
    />
  );
}
