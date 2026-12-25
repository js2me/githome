import { useViewModel } from 'mobx-view-model-solid';
import type { DiffSearchVM } from '../../../model/diff-search';
import { DiffSearchControls } from './diff-search-controls.solid';
export const DiffSearchFindBar = () => {
  const model = useViewModel<DiffSearchVM>();

  return (
    <div
      class="git-diff-find-bar glass-overlay fixed top-[calc(var(--workbench-header-height,36px)+8px)] z-40 hidden items-center gap-1.5 rounded-lg px-2 py-1.5 data-[open]:flex sm:[--diff-find-gap:2rem]"
      data-open={model.isOpen || model.hasQuery || undefined}
      data-inline-on-touch={model.payload.inlineOnTouch || undefined}
      data-has-query={model.hasQuery || undefined}
    >
      <DiffSearchControls />
    </div>
  );
};
