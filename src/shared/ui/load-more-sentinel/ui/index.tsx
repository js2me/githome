import { withPropsViewModel } from 'mobx-view-model-solid';
import { bindElement } from '@/shared/lib/solid/dom';
import { LoadMoreSentinelVM } from '../model/vm';
export const LoadMoreSentinel = withPropsViewModel(
  LoadMoreSentinelVM,
  ({ model }) => {
    return (
      <div
        ref={(element) => bindElement(element, () => model.sentinel)}
        aria-hidden="true"
        class="h-px w-full"
      />
    );
  },
);
