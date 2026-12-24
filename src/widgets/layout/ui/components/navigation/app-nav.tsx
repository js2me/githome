import type { JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { bindElement, derived } from '@/shared/lib/solid/dom';
import {
  attachWorkbenchFooter,
  isMobileWorkbench,
} from '@/shared/ui/workbench/model/mobile-layout';
import logo from '../../../../../../resources/githome-mark.svg';
import type { LayoutVM } from '../../../model/vm';
import { SettingsDialog } from '../settings-dialog';
import { WorkspacePicker } from '../workspace/switcher/workspace-picker';
import { WorkspaceTabs } from '../workspace/workspace-tabs';
import { OfflineStatus } from './offline-status';
export const AppNav = (_props: {
  model: LayoutVM;
  command?: JSX.Element;
  onHome?: () => void;
}) => {
  const model = _props.model;
  const mobile = derived(() => isMobileWorkbench());
  const Bar = () => (mobile.value ? ('footer' as const) : ('header' as const));
  const settings = <SettingsDialog model={model} />;
  const picker = <WorkspacePicker />;
  return (
    <Dynamic
      component={Bar()}
      ref={(element: HTMLElement) =>
        bindElement(element, () =>
          mobile.value ? attachWorkbenchFooter : undefined,
        )
      }
      class={mobile.value ? 'workbench-footer' : 'workbench-header'}
    >
      <div class="workbench-toolbar">
        <button
          class="workbench-brand"
          type="button"
          aria-label={t('navigation.githomeHome')}
          onClick={_props.onHome ?? model.openHome}
        >
          <img src={logo} alt="" class="size-5" />
        </button>
        {mobile.value && settings}
        <WorkspaceTabs
          layout={model}
          mobile={mobile.value}
          picker={!mobile.value && picker}
        />
        <div class="workbench-tools">
          <OfflineStatus model={model} />
          {_props.command}
          {!mobile.value && settings}
        </div>
        {mobile.value && picker}
      </div>
    </Dynamic>
  );
};
