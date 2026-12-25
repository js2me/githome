import { useCreateViewModel } from 'mobx-view-model-solid';
import { cn } from '@/shared/lib/cn';
import { PopupVM } from '../model/vm';
import { PopupPanel } from './components/popup-panel';
import { PopupTrigger } from './components/popup-trigger';
import { PopupContext } from './popup-context';

const PopupRoot = (props: PopupVM['payload']) => {
  const model = useCreateViewModel(PopupVM, () => ({
    isOpen: props.isOpen,
    onClose: props.onClose,
    className: props.className,
    unwrapped: props.unwrapped,
    children: null,
  }));
  return (
    <PopupContext.Provider
      value={{
        get isOpen() {
          return props.isOpen;
        },
        setTriggerRef: model.trigger,
        setPopupRef: model.panel,
        setFloatingPanel: model.setFloatingPanel,
      }}
    >
      {props.unwrapped ? (
        props.children
      ) : (
        <div class={cn('relative', props.className)}>{props.children}</div>
      )}
    </PopupContext.Provider>
  );
};
export const Popup = Object.assign(PopupRoot, {
  Trigger: PopupTrigger,
  Panel: PopupPanel,
});
