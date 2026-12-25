import { useViewModel } from 'mobx-view-model-solid';
import { createMemo } from 'solid-js';
import type { InlineDiffThread } from '@/shared/lib/gitlab/discussions/diff-discussions';
import { DiffThreadRow } from '@/shared/ui/git-diff/ui/components/diff-rows/discussions/diff-thread-row';
import { FilesPageVM } from '../../../model/vm';
export const SourceThreads = (props: { threads: InlineDiffThread[] }) => {
  const model = useViewModel(FilesPageVM);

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
