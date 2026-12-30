import { MrReports } from '../lifecycle/reports/mr-reports';
import { MrPipelines } from '../pipelines/mr-pipelines';
import { MergeRequestMetadata } from './merge-request-metadata';
import { MrRelatedPanel } from './relations/mr-related-panel';
import { MrTime } from './time-tracking';
export const MrContextPanel = () => {
  return (
    <>
      <MergeRequestMetadata />
      <MrRelatedPanel />
      <MrTime />
      <MrReports place="panel" />
      <MrPipelines />
    </>
  );
};
