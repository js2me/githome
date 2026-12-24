import { withPropsViewModel } from 'mobx-view-model-solid';
import { splitProps } from 'solid-js';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';
import { bindElement } from '@/shared/lib/solid/dom';
import { GitlabUserProfile } from '@/shared/ui/gitlab-user-profile/ui';
import { Popup } from '@/shared/ui/popup/ui';
import { UserPopoverVM } from '../../model/vm';
export const ConnectedUserPopover = withPropsViewModel(
  UserPopoverVM,
  ({ model }) => {
    const [, rest] = splitProps(model.payload, [
      'connection',
      'target',
      'className',
      'onClick',
    ]);
    return (
      <Popup isOpen={model.open} onClose={model.close} unwrapped>
        <Popup.Trigger>
          {(ref) => (
            <button
              {...rest}
              ref={(element) => bindElement(element, () => ref)}
              data-workspace-href={userProfileHref(
                model.payload.connection.id,
                model.payload.target,
              )}
              type="button"
              class={cn(
                'cursor-pointer text-start hover:underline',
                model.payload.className,
              )}
              aria-haspopup="dialog"
              aria-expanded={model.open}
              onClick={(event) => {
                model.payload.onClick?.(event);
                if (event.defaultPrevented) return;
                event.stopPropagation();
                model.toggle();
              }}
            />
          )}
        </Popup.Trigger>
        <Popup.Panel
          floating
          ariaLabel={t('users.profile')}
          className="w-96 overflow-y-auto overscroll-contain text-start text-fg-default text-sm"
        >
          <GitlabUserProfile
            connection={model.payload.connection}
            target={model.payload.target}
            compact
          />
        </Popup.Panel>
      </Popup>
    );
  },
);
