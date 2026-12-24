import { withViewModel } from 'mobx-view-model-solid';
import { createUniqueId, type JSX } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { bindElement, styleSize } from '@/shared/lib/solid/dom';
import { ChevronDown } from '@/shared/lib/solid/icons';
import { RequestDescriptionVM } from '../../../model/request-description';
import './request-description.css';
export const RequestDescription = withViewModel(
  RequestDescriptionVM,
  (_props: { model: RequestDescriptionVM; children: JSX.Element }) => {
    const model = _props.model;
    const contentId = createUniqueId();
    return (
      <div class="relative" data-mr-description="">
        <div
          id={contentId}
          class="mr-description-preview"
          data-collapsed={model.collapsed || undefined}
          style={{
            'max-height': styleSize(
              model.expanded ? undefined : model.maxHeight,
            ),
          }}
          oncapture:focus={model.revealFocusedContent}
        >
          <div
            class="flow-root"
            ref={(element) => bindElement(element, () => model.attach)}
          >
            {_props.children}
          </div>
        </div>
        {model.overflowing && (
          <div class="mr-description-toggle">
            <button
              type="button"
              class="glass-control inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-3 font-medium text-xs"
              aria-controls={contentId}
              aria-expanded={model.expanded}
              onClick={model.toggle}
            >
              {t(
                model.expanded
                  ? 'review.collapseDescription'
                  : 'review.expandDescription',
              )}
              <ChevronDown
                className={model.expanded ? 'size-3.5 rotate-180' : 'size-3.5'}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>
    );
  },
);
