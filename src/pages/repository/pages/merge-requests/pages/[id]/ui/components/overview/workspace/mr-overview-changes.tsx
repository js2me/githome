import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ReviewChangesPane } from '@/shared/ui/review-workspace/changes-pane';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';

export const MrOverviewChanges = observer(
  ({ model, content }: { model: MergeRequestDetailVM; content: ReactNode }) => {
    const detail = model.parentViewModel.mrInfo.detailView;
    if (!detail) return null;
    const { commits } = model;
    const count = commits.selectedId
      ? commits.changes.length
      : detail.changes.length;
    const loading = commits.selectedId
      ? commits.query.isLoading || commits.diffQuery.isLoading
      : detail.isPreparingDiffs;

    return (
      <ReviewChangesPane count={count} loading={loading} content={content} />
    );
  },
);
