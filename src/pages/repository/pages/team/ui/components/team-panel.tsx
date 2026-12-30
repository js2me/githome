import { withPropsViewModel } from 'mobx-view-model-solid';
import { Show } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import '../team.css';
import { StatusMessage } from '@/shared/ui/status-message/ui';
import { errorMessage } from '../../model/team';
import { TeamPanelVM } from '../../model/team-panel';
import { SharingDialog } from '../../sharing/ui';
import { AccessRequests } from './access-requests';
import { MemberDialog } from './member-dialog';
import { RequestDialog } from './request-dialog';
import { SharedGroups } from './shared-groups';
import { TeamControls } from './team-controls';
import { TeamTable } from './team-table';
export const TeamPanel = withPropsViewModel(TeamPanelVM, (props) => {
  const model = props.model;
  const requests = () => model.filter === 'request';
  return (
    <section class="team-panel space-y-3" aria-label={t('team.title')}>
      <TeamControls />
      {model.message && (
        <StatusMessage error={model.message === 'team.requestChanged'}>
          {t(model.message)}
        </StatusMessage>
      )}
      {model.error != null && !model.loading && (
        <StatusMessage error>
          {errorMessage(model.error)}
          <button
            type="button"
            class="gh-btn gh-btn-sm ms-2"
            onClick={model.reload}
          >
            {t('common.retry')}
          </button>
        </StatusMessage>
      )}
      {model.loading ? (
        <StatusMessage>{t('common.loading')}</StatusMessage>
      ) : model.filter === 'groups' ? (
        <SharedGroups />
      ) : requests() ? (
        model.error == null && <AccessRequests />
      ) : model.visible.length > 0 ? (
        <TeamTable
          scope={props.scope}
          entries={model.visible}
          access={model.access}
          onEdit={(entry) =>
            model.openDialog({
              type: 'edit',
              entry,
            })
          }
          onRemove={(entry) =>
            model.openDialog({
              type: 'remove',
              entry,
            })
          }
        />
      ) : (
        model.error == null && <StatusMessage>{t('team.empty')}</StatusMessage>
      )}
      {model.dialogAction && (
        <MemberDialog
          scope={props.scope}
          action={model.dialogAction}
          access={model.access}
          excluded={model.direct.map(({ id }) => id)}
          onClose={model.closeDialog}
          onSuccess={model.saved}
        />
      )}
      <Show when={model.operation} keyed>
        {(operation) => (
          <SharingDialog
            connection={props.scope.connection}
            operation={operation}
            onClose={model.closeDialog}
            onRefresh={model.saved}
          />
        )}
      </Show>
      <Show when={model.review} keyed>
        {(review) => (
          <RequestDialog
            connection={props.scope.connection}
            target={review.target}
            request={review.request}
            approve={review.approve}
            onClose={model.closeDialog}
            onDone={model.saved}
          />
        )}
      </Show>
    </section>
  );
});
