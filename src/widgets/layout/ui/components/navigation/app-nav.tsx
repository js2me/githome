import type { JSX } from 'solid-js';
import { createMemo } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { t } from '@/shared/lib/i18n';
import { bindElement } from '@/shared/lib/solid/dom';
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
export const AppNav = (props: {
  model: LayoutVM;
  command?: JSX.Element;
  onHome?: () => void;
}) => {
  const model = props.model;
  const mobile = createMemo(() => isMobileWorkbench());
  const Bar = () => (mobile() ? ('footer' as const) : ('header' as const));
  const settings = <SettingsDialog model={model} />;
  const picker = <WorkspacePicker />;
  return (
    <Dynamic
      component={Bar()}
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
        <WorkspaceTabs
          layout={model}
          mobile={mobile()}
          picker={!mobile() && picker}
        />
        <div class="workbench-tools">
          <OfflineStatus model={model} />
          {props.command}
          {!mobile() && settings}
        </div>
        {mobile() && picker}
      </div>
    </Dynamic>
  );
};
