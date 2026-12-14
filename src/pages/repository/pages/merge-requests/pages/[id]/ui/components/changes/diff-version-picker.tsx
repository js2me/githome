import type { GitLabMergeRequestVersionDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { Select } from '@/shared/ui/select/ui';
import { getVersionLabel } from '../../../model/changes/diff-version-picker';

export function DiffVersionPicker({
  versions,
  selectedVersionId,
  onSelectVersion,
  saved,
}: {
  versions: GitLabMergeRequestVersionDC[];
  selectedVersionId: number | null;
  onSelectVersion: (id: number | null) => void;
  saved: boolean;
}) {
  const selectedIndex = Math.max(
    0,
    versions.findIndex(({ id }) => id === selectedVersionId),
  );
  const options = versions.map((version, index) => ({
    id: String(version.id),
    label: getVersionLabel(version, index, versions.length),
    selected: index === selectedIndex,
    onSelect: () => onSelectVersion(index === 0 ? null : version.id),
  }));

  return (
    <Select
      className="mr-version-select"
      size="s"
      menuAlign="start"
      menuLabel={
        saved
          ? t('connection.savedDiff')
          : (options[selectedIndex]?.label ?? t('review.latestVersion'))
      }
      options={options}
      disabled={options.length <= 1}
    />
  );
}
