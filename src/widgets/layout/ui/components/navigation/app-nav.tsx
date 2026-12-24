import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { t } from '@/shared/lib/i18n';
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

export const AppNav = observer(
  ({
    model,
    command,
    onHome,
  }: {
    model: LayoutVM;
    command?: ReactNode;
    onHome?: () => void;
  }) => {
    const mobile = isMobileWorkbench();
    const Bar = mobile ? 'footer' : 'header';
    const settings = <SettingsDialog model={model} />;
    const picker = <WorkspacePicker />;
    return (
      <Bar
        ref={mobile ? attachWorkbenchFooter : undefined}
        className={mobile ? 'workbench-footer' : 'workbench-header'}
      >
        <div className="workbench-toolbar">
          <button
            className="workbench-brand"
            type="button"
            aria-label={t('navigation.githomeHome')}
            onClick={onHome ?? model.openHome}
          >
            <img src={logo} alt="" className="size-5" />
          </button>
          {mobile && settings}
          <WorkspaceTabs
            layout={model}
            mobile={mobile}
            picker={!mobile && picker}
          />
          <div className="workbench-tools">
            <OfflineStatus model={model} />
            {command}
            {!mobile && settings}
          </div>
          {mobile && picker}
        </div>
      </Bar>
    );
  },
);
