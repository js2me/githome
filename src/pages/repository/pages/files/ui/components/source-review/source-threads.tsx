import { createMemo } from 'solid-js';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { DiffThreadRow } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-thread-row';
import type { FilesPageVM } from '../../../model/vm';
export const SourceThreads = (props: {
  model: FilesPageVM;
  threads: InlineDiffThread[];
}) => {
  const model = props.model;
  const markdownScope = createMemo(() => ({
    projectId: model.projectId ?? 0,
    projectPath: model.projectPath,
    connection: model.connection,
  }));
  return (
    <>
      {props.threads.map((thread) => (
        <DiffThreadRow
          thread={thread}
          placement="file"
          markdownScope={markdownScope()}
        />
      ))}
    </>
  );
};
