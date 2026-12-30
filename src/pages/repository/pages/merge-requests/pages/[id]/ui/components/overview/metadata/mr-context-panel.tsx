import { useViewModel } from 'mobx-view-model-solid';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrReports } from '../lifecycle/reports/mr-reports';
import { MrPipelines } from '../pipelines/mr-pipelines';
import { MergeRequestMetadata } from './merge-request-metadata';
export const MrContextPanel = () => {
  const model = useViewModel(MergeRequestDetailVM);

  return (
    <>
      <MergeRequestMetadata model={model.metadata} />
      <MrReports place="panel" />
      <MrPipelines />
    </>
  );
};
