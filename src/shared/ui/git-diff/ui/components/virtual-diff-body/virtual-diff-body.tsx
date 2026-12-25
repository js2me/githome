import { For } from 'solid-js';
import { bindElement } from '@/shared/lib/solid/dom';
import type { FileGitDiff } from '../../../model/file-git-diff';
import { DiffRowFrame } from './diff-row-frame';
import { VirtualizedDiffBody } from './virtualized-diff-body';
export const DiffBody = (props: { fileGitDiff: FileGitDiff }) => {
  return (
    <>
      {props.fileGitDiff.rows.virtualized ? (
        <VirtualizedDiffBody file={props.fileGitDiff} />
      ) : (
        <div
          ref={(element) =>
            bindElement(element, () => props.fileGitDiff.navigation.bodyRef)
          }
          class="git-diff-rows w-full"
        >
          <For each={props.fileGitDiff.rows.baseVirtualRows}>
            {(row, index) => (
              <DiffRowFrame
                row={row}
                index={index()}
                file={props.fileGitDiff}
              />
            )}
          </For>
        </div>
      )}
    </>
  );
};
