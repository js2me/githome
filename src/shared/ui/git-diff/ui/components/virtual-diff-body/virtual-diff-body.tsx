import { observer } from 'mobx-react-lite';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRowFrame } from './diff-row-frame';
import { VirtualizedDiffBody } from './virtualized-diff-body';

export const DiffBody = observer(
  ({ fileGitDiff: file }: { fileGitDiff: FileGitDiff }) => {
    const { rows, navigation } = file;
    if (rows.virtualized) return <VirtualizedDiffBody file={file} />;
    return (
      <div ref={navigation.bodyRef} className="git-diff-rows w-full">
        {rows.baseVirtualRows.map((row, index) => (
          <DiffRowFrame key={row.id} row={row} index={index} file={file} />
        ))}
      </div>
    );
  },
);
