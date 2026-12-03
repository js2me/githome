import { ChevronDown } from '@gravity-ui/icons';
import { withViewModel } from 'mobx-view-model-react';
import { type ReactNode, useId } from 'react';
import { t } from '@/shared/lib/i18n';
import { RequestDescriptionVM } from '../../../model/request-description';
import './request-description.css';

export const RequestDescription = withViewModel(
  RequestDescriptionVM,
  ({
    model,
    children,
  }: {
    model: RequestDescriptionVM;
    children: ReactNode;
  }) => {
    const contentId = useId();
    const { collapsed, expanded, overflowing } = model;

    return (
      <div className="relative" data-mr-description="">
        <div
          id={contentId}
          className="mr-description-preview"
          data-collapsed={collapsed || undefined}
          style={{ maxHeight: expanded ? undefined : model.maxHeight }}
          onFocusCapture={model.revealFocusedContent}
        >
          <div className="flow-root" ref={model.attach}>
            {children}
          </div>
        </div>
        {overflowing && (
          <div className="mr-description-toggle">
            <button
              type="button"
              className="glass-control inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-3 font-medium text-xs"
              aria-controls={contentId}
              aria-expanded={expanded}
              onClick={model.toggle}
            >
              {t(
                expanded
                  ? 'review.collapseDescription'
                  : 'review.expandDescription',
              )}
              <ChevronDown
                className={expanded ? 'size-3.5 rotate-180' : 'size-3.5'}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>
    );
  },
);
