import { observer } from 'mobx-react-lite';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { DiffThreadRow } from '@/shared/ui/git-diff/ui/components/diff-rows';
import type { FilesPageVM } from '../../../model/vm';

export const SourceThreads = observer(
  ({ model, threads }: { model: FilesPageVM; threads: InlineDiffThread[] }) => {
    const markdownScope = {
      projectId: model.projectId ?? 0,
      projectPath: model.projectPath,
      connection: model.connection,
    };
    return threads.map((thread) => (
      <DiffThreadRow
        key={thread.discussionId}
        thread={thread}
        placement="file"
        markdownScope={markdownScope}
      />
    ));
  },
);
