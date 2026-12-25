import { useViewModel } from 'mobx-view-model-solid';
import { createMemo, type JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
import {
  attachWorkbenchFooter,
  isMobileWorkbench,
} from '@/shared/ui/workbench/model/mobile-layout';
import logo from '../../../../../../resources/githome-mark.svg';
import { LayoutVM } from '../../../model/vm';
import { SettingsDialog } from '../settings-dialog';
import { WorkspacePicker } from '../workspace/switcher/workspace-picker';
import { WorkspaceTabs } from '../workspace/workspace-tabs';
import { OfflineStatus } from './offline-status';
export const AppNav = (props: {
  command?: JSX.Element;
  onHome?: () => void;
}) => {
  const model = useViewModel(LayoutVM);

  const mobile = createMemo(() => isMobileWorkbench());
  const settings = <SettingsDialog />;
  const picker = <WorkspacePicker />;
  return (
    <Dynamic
      component={mobile() ? 'footer' : 'header'}
      ref={(element: HTMLElement) =>
        bindElement(element, () =>
          mobile() ? attachWorkbenchFooter : undefined,
        )
      }
      class={mobile() ? 'workbench-footer' : 'workbench-header'}
    >
      <div class="workbench-toolbar">
        <button
          class="workbench-brand"
          type="button"
          aria-label={t('navigation.githomeHome')}
          onClick={props.onHome ?? model.openHome}
        >
          <img src={logo} alt="" class="size-5" />
        </button>
        {mobile() && settings}
        <WorkspaceTabs mobile={mobile()} picker={!mobile() && picker} />
        <div class="workbench-tools">
          <OfflineStatus />
          {props.command}
          {!mobile() && settings}
        </div>
        {mobile() && picker}
      </div>
    </Dynamic>
  );
};
