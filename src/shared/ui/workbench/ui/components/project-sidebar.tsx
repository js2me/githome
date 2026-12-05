import type { ComponentType, SVGProps } from 'react';
import { t } from '@/shared/lib/i18n';

export const WorkbenchProjectSidebar = ({
  sections,
}: {
  sections: readonly {
    label: string;
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    count?: number;
    current: boolean;
    open: () => void;
  }[];
}) => (
  <div className="workbench-sidebar">
    <nav
      aria-label={t('repository.projectSections')}
      className="workbench-sections"
    >
      {sections.map(({ label, icon: Icon, count, current, open }) => (
        <button
          type="button"
          key={label}
          title={label}
          aria-current={current ? 'page' : undefined}
          onClick={open}
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="workbench-section-label">{label}</span>
          {count !== undefined && (
            <span className="workbench-section-count">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </button>
      ))}
    </nav>
  </div>
);
