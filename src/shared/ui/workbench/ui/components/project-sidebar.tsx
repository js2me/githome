import type { Component } from 'solid-js';
import { t } from '@/shared/lib/i18n';
export const WorkbenchProjectSidebar = (_props: {
  sections: readonly {
    label: string;
    icon: Component<import('@/shared/ui/svg-icon/ui').IconProps>;
    count?: number;
    current: boolean;
    href?: string;
    open: () => void;
  }[];
}) => {
  return (
    <div class="workbench-sidebar">
      <nav
        aria-label={t('repository.projectSections')}
        class="workbench-sections"
      >
        {_props.sections.map(
          ({ label, icon: Icon, count, current, href, open }) => (
            <button
              type="button"
              title={label}
              aria-current={current ? 'page' : undefined}
              data-workspace-href={href}
              onClick={open}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span class="workbench-section-label">{label}</span>
              {count !== undefined && (
                <span class="workbench-section-count">
                  {count > 9 ? '9+' : count}
                </span>
              )}
            </button>
          ),
        )}
      </nav>
    </div>
  );
};
