import { createMemo } from 'solid-js';
import type { GitLabMergeRequestVersionDC } from '@/shared/api/gitlab/data-contracts';
import { t } from '@/shared/lib/i18n';
import { Select } from '@/shared/ui/select/ui';
import { getVersionLabel } from '../../../model/changes/diff-version-picker';
export function DiffVersionPicker(props: {
  versions: GitLabMergeRequestVersionDC[];
  selectedVersionId: number | null;
  onSelectVersion: (id: number | null) => void;
  saved: boolean;
}) {
  const selectedIndex = createMemo(() =>
    Math.max(
      0,
      props.versions.findIndex(({ id }) => id === props.selectedVersionId),
    ),
  );
  const options = createMemo(() =>
    props.versions.map((version, index) => ({
      id: String(version.id),
      label: getVersionLabel(version, index, props.versions.length),
      selected: index === selectedIndex(),
      onSelect: () => props.onSelectVersion(index === 0 ? null : version.id),
    })),
  );
  return (
    <Select
      className="mr-version-select"
      size="s"
      menuAlign="start"
      menuLabel={
        props.saved
          ? t('connection.savedDiff')
          : (options()[selectedIndex()]?.label ?? t('review.latestVersion'))
      }
      options={options()}
      disabled={options().length <= 1}
    />
  );
}
