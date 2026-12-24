import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { derived } from '@/shared/lib/solid/dom';
import { DiffThreadRow } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-thread-row';
import type { FilesPageVM } from '../../../model/vm';
export const SourceThreads = (_props: {
  model: FilesPageVM;
  threads: InlineDiffThread[];
}) => {
  const model = _props.model;
  const markdownScope = derived(() => ({
    projectId: model.projectId ?? 0,
    projectPath: model.projectPath,
    connection: model.connection,
  }));
  return (
    <>
      {_props.threads.map((thread) => (
        <DiffThreadRow
          thread={thread}
          placement="file"
          markdownScope={markdownScope.value}
        />
      ))}
    </>
  );
};
