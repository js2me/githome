import { useCreateViewModel } from 'mobx-view-model-solid';
import { children, type JSX } from 'solid-js';
import { bindElement } from '@/shared/lib/solid/dom';
import logo from '../../../../../resources/githome-mark.svg';
import { HomeDashboardKeyboardVM } from '../model/keyboard-navigation';
import './dashboard.css';
export const HomeDashboard = (props: {
  connection?: string;
  account: JSX.Element;
  activity?: JSX.Element;
  command: JSX.Element;
  mobileNavigation?: JSX.Element;
  panel?: 'projects' | 'groups' | 'requests';
  hint?: string;
  review: JSX.Element;
  projects: JSX.Element;
  recent: JSX.Element;
}) => {
  const activity = children(() => props.activity);
  const keyboard = useCreateViewModel(HomeDashboardKeyboardVM);
  return (
    <div
      ref={(element) => bindElement(element, () => keyboard.root)}
      class="home-dashboard"
      data-home-panel={props.panel}
    >
      <header
        class="home-dashboard-header"
        data-with-activity={activity() ? '' : undefined}
      >
        <div class="home-dashboard-identity">
          {props.connection ? (
            <div class="home-dashboard-brand">
              <img src={logo} alt="" width={32} height={32} />
              <div class="min-w-0">
                <h1>GitHome</h1>
                <p class="home-connection" title={props.connection}>
                  {props.connection}
                </p>
              </div>
            </div>
          ) : (
            <h1 class="sr-only">GitHome</h1>
          )}
          <div class="home-dashboard-account">{props.account}</div>
          {activity()}
        </div>
        <div class="home-dashboard-search">
          {props.command}
          {props.hint && <p class="home-start-hint">{props.hint}</p>}
        </div>
      </header>
      {props.mobileNavigation}
      <div class="home-dashboard-grid">
        {props.review}
        <div class="home-dashboard-sidebar">
          {props.projects}
          {props.recent}
        </div>
      </div>
    </div>
  );
};
