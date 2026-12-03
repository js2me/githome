import { useCreateViewModel } from 'mobx-view-model-react';
import type { ReactNode } from 'react';
import logo from '../../../../../resources/githome-mark.svg';
import { HomeDashboardKeyboardVM } from '../model/keyboard-navigation';
import './dashboard.css';

export const HomeDashboard = ({
  connection,
  account,
  activity,
  command,
  hint,
  review,
  projects,
  recent,
}: {
  connection?: string;
  account: ReactNode;
  activity?: ReactNode;
  command: ReactNode;
  hint?: string;
  review: ReactNode;
  projects: ReactNode;
  recent: ReactNode;
}) => {
  const keyboard = useCreateViewModel(HomeDashboardKeyboardVM);

  return (
    <div ref={keyboard.root} className="home-dashboard">
      <header
        className="home-dashboard-header"
        data-with-activity={activity ? '' : undefined}
      >
        <div className="home-dashboard-identity">
          {connection ? (
            <div className="home-dashboard-brand">
              <img src={logo} alt="" width={32} height={32} />
              <div className="min-w-0">
                <h1>GitHome</h1>
                <p className="home-connection" title={connection}>
                  {connection}
                </p>
              </div>
            </div>
          ) : (
            <h1 className="sr-only">GitHome</h1>
          )}
          <div className="home-dashboard-account">{account}</div>
          {activity}
        </div>
        <div className="home-dashboard-search">
          {command}
          {hint && <p className="home-start-hint">{hint}</p>}
        </div>
      </header>
      <div className="home-dashboard-grid">
        {review}
        <div className="home-dashboard-sidebar">
          {projects}
          {recent}
        </div>
      </div>
    </div>
  );
};
