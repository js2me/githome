import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ReviewCommitPicker } from '@/shared/ui/review-workspace/commit-picker';
import { ReviewFilesSidebar } from '@/shared/ui/review-workspace/files-sidebar';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { DiffVersionPicker } from '../../changes/diff-version-picker';
import { MrCommitList } from './mr-commit-list';

export const MrFilesSidebar = observer(
  ({ model, tree }: { model: MergeRequestDetailVM; tree: ReactNode }) => {
    const detail = model.parentViewModel.mrInfo.detailView;
    if (!detail) return null;

    const { commits, mobileFiles } = model;
    const { selected, selectedId } = commits;
    const count = selectedId ? commits.changes.length : detail.changes.length;

    return (
      <ReviewFilesSidebar
        mobileFiles={mobileFiles}
        filesPane={model.filesPane}
        count={count}
        tree={tree}
        filters={
          <>
            <DiffVersionPicker
              versions={detail.diffVersions}
              selectedVersionId={detail.selectedDiffVersionId}
              onSelectVersion={model.selectVersion}
            />
            <ReviewCommitPicker
              pickerRef={model.commitPicker}
              selected={selected?.short_id ?? selectedId?.slice(0, 8) ?? null}
              onOpen={() => commits.load()}
              onReset={() => model.selectCommit(null)}
            >
              <MrCommitList model={commits} onSelect={model.selectCommit} />
            </ReviewCommitPicker>
          </>
        }
      />
    );
  },
);
