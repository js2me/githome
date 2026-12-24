import { For } from 'solid-js';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRowFrame } from './diff-row-frame';
import { VirtualizedDiffBody } from './virtualized-diff-body';
export const DiffBody = (_props: { fileGitDiff: FileGitDiff }) => {
  return (
    <>
      {(() => {
        if (_props.fileGitDiff.rows.virtualized)
          return <VirtualizedDiffBody file={_props.fileGitDiff} />;
        return (
          <div
            ref={(element) =>
              bindElement(element, () => _props.fileGitDiff.navigation.bodyRef)
            }
            class="git-diff-rows w-full"
          >
            <For each={_props.fileGitDiff.rows.baseVirtualRows}>
              {(row, index) => (
                <DiffRowFrame
                  row={row}
                  index={index()}
                  file={_props.fileGitDiff}
                />
              )}
            </For>
          </div>
        );
      })()}
    </>
  );
};
