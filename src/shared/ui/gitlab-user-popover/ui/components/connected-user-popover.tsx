import { withPropsViewModel } from 'mobx-view-model-react';
import { cn } from '@/shared/lib/cn';
import { t } from '@/shared/lib/i18n';
import { userProfileHref } from '@/shared/lib/navigation/user-profile';
import { GitlabUserProfile } from '@/shared/ui/gitlab-user-profile/ui';
import { Popup } from '@/shared/ui/popup/ui';
import { UserPopoverVM } from '../../model/vm';

export const ConnectedUserPopover = withPropsViewModel(
  UserPopoverVM,
  ({ model }) => {
    const { connection, target, className, onClick, ...rest } = model.payload;
    const { open } = model;

    return (
      <Popup isOpen={open} onClose={model.close} unwrapped>
        <Popup.Trigger>
          {(ref) => (
            <button
              {...rest}
              ref={ref}
              data-workspace-href={userProfileHref(connection.id, target)}
              type="button"
              className={cn(
                'cursor-pointer text-start hover:underline',
                className,
              )}
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={(event) => {
                onClick?.(event);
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
          <GitlabUserProfile connection={connection} target={target} compact />
        </Popup.Panel>
      </Popup>
    );
  },
);
