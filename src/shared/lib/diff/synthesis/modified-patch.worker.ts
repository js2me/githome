import { buildModifiedFileUnifiedDiff } from '../build-synthetic-diff';

self.onmessage = ({
  data,
}: MessageEvent<Parameters<typeof buildModifiedFileUnifiedDiff>>) => {
  self.postMessage(buildModifiedFileUnifiedDiff(...data));
};
