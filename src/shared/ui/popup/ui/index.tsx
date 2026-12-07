import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { PopupVM } from '../model/vm';
import { PopupPanel } from './components/popup-panel';
import { PopupTrigger } from './components/popup-trigger';
import { PopupContext } from './popup-context';

const PopupRoot = withPropsViewModel(PopupVM, ({ model }) => {
  const { isOpen, className, children, unwrapped } = model.payload;
  return (
    <PopupContext.Provider
      value={{
        isOpen,
        setTriggerRef: model.trigger,
        setPopupRef: model.panel,
        setFloatingPanel: model.setFloatingPanel,
      }}
    >
      {unwrapped ? (
        children
      ) : (
        <div className={cn('relative', className)}>{children}</div>
      )}
    </PopupContext.Provider>
  );
});

export const Popup = Object.assign(PopupRoot, {
  Trigger: PopupTrigger,
  Panel: PopupPanel,
});
