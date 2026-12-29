import { useViewModel, withPropsViewModel } from 'mobx-view-model-solid';
import { createMemo, createSignal, Show } from 'solid-js';
import { CloneMergeRequestVM } from '@/features/local-cloning/model/vm';
import {
  actionLabels,
  type ManagementAction,
} from '@/features/manage-merge-request/model/vm';
import { ManageMergeRequest } from '@/features/manage-merge-request/ui';
import { mergedCommit } from '@/shared/api/gitlab/endpoints/merge-requests/management/merged-commit';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, Xmark } from '@/shared/lib/solid/icons';
import type { SelectOption } from '@/shared/ui/select/model/vm';
import { Select } from '@/shared/ui/select/ui';
import { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
export const MrActionsMenu = withPropsViewModel(
  CloneMergeRequestVM,
  (props) => {
    const detail = useViewModel(MergeRequestDetailVM);
    const model = props.model;
    const [selected, setSelected] = createSignal<ManagementAction>();
    const busy = () =>
      !!detail.parentViewModel.mrInfo.actionInProgress ||
      detail.merge.isMerging;
    const managementOptions = (hasPrevious: boolean) => {
      const options: SelectOption[] = [];
      const { request } = props;
      if (props.context) {
        const add = (action: ManagementAction, separatorBefore = false) =>
          options.push({
            id: action,
            label: t(actionLabels[action]),
            separatorBefore,
            onSelect: busy() ? undefined : () => setSelected(action),
          });
        add('edit', hasPrevious);
        add('dependencies');
        if (mergedCommit(request)) {
          add('revert');
          add('cherry_pick');
        }
        if (
          request.state === 'opened' &&
          (request.has_conflicts ||
            request.detailed_merge_status === 'conflict')
        )
          add('conflicts');
        if (request.state === 'closed') add('reopen');
        if (request.state === 'opened') {
          add('rebase');
          add('pipelines');
        }
        add(request.subscribed ? 'unsubscribe' : 'subscribe', true);
        add('todo');
        add('time');
        add(request.discussion_locked ? 'unlock' : 'lock');
        add('delete', true);
      }
      return options;
    };
    const options = createMemo(() => {
      const options: SelectOption[] = [];
      const { request } = props;
      if (model.available) {
        options.push({
          id: 'clone',
          label: t('localCopies.clone'),
          onSelect: model.busy ? undefined : model.clone,
        });
      }
      for (const [url, project] of detail.parentViewModel.jiraSummary
        .jiraProjects) {
        options.push({
          id: url,
          label: `Jira · ${project}`,
          ariaLabel: t('review.openProjectInJira', {
            v1: project,
          }),
          icon: <ArrowUpRightFromSquare />,
          href: url,
          target: '_blank',
        });
      }
      if (request.state === 'opened' || request.state === 'locked') {
        const { actionInProgress } = detail.parentViewModel.mrInfo;
        options.push({
          id: 'close',
          label: t(
            actionInProgress === 'close' ? 'review.closing' : 'common.close',
          ),
          icon: <Xmark />,
          separatorBefore: options.length > 0,
          onSelect: busy() ? undefined : detail.showCloseMrDialog,
        });
      }
      return [...options, ...managementOptions(options.length > 0)];
    });
    return (
      <>
        <Show when={selected()} keyed>
          {(action) => (
            <Show when={props.context}>
              {(scope) => (
                <ManageMergeRequest
                  action={action}
                  project={scope().project}
                  connection={scope().connection}
                  request={props.request}
                  onClose={() => setSelected(undefined)}
                  onChanged={() =>
                    void detail.parentViewModel.mrInfo
                      .refreshMetadata()
                      .catch(() => undefined)
                  }
                />
              )}
            </Show>
          )}
        </Show>
        {options().length > 0 && (
          <div class="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
            {model.error && (
              <span role="alert" class="text-[var(--color-danger-fg)] text-xs">
                {model.error}
              </span>
            )}
            {model.busy || model.path ? (
              <span
                role="status"
                class="break-all text-fg-muted text-xs"
                title={model.path || undefined}
              >
                {t(model.busy ? 'localCopies.cloning' : 'localCopies.cloned')}
              </span>
            ) : null}
            <Select
              className="[&_ul]:max-h-[55dvh] [&_ul]:overflow-y-auto"
              menuLabel={t('common.actions')}
              triggerClassName="min-h-8 gap-1.5 rounded-md px-2.5 font-medium text-xs"
              openOnHover
              options={options()}
            />
          </div>
        )}
      </>
    );
  },
);
