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
  latest: boolean;
  comparisonLabel?: string;
  loading: boolean;
}) {
  const selectedIndex = createMemo(() => {
    if (props.comparisonLabel) return -1;
    if (props.latest) return 0;
    // The first entry always opens the live diff, even if GitLab's list is still stale.
    return props.versions.findIndex(
      ({ id }, index) => index > 0 && id === props.selectedVersionId,
    );
  });
  const options = createMemo(() =>
    props.versions.map((version, index) => ({
      id: String(version.id),
      label: getVersionLabel(version, index, props.versions.length),
      selected: index === selectedIndex(),
      onSelect: () => props.onSelectVersion(index === 0 ? null : version.id),
    })),
  );
  const label = () => {
    if (props.comparisonLabel) return props.comparisonLabel;
    if (props.saved) return t('connection.savedDiff');
    if (props.latest) return t('review.latestVersion');
    const selected = options()[selectedIndex()];
    if (selected) return selected.label;
    if (props.selectedVersionId !== null) return t('discussion.olderDiff');
    return t(props.loading ? 'common.loading' : 'review.versionUnavailable');
  };
  return (
    <Select
      className="mr-version-select"
      size="s"
      menuAlign="start"
      menuLabel={label()}
      options={options()}
      disabled={!options().length || (props.latest && options().length === 1)}
    />
  );
}
