import { withPropsViewModel } from 'mobx-view-model-solid';
import {
  type CloneMergeRequestPayload,
  CloneMergeRequestVM,
} from '@/features/local-cloning/model/vm';
import { t } from '@/shared/lib/i18n';
import { ArrowUpRightFromSquare, Xmark } from '@/shared/lib/solid/icons';
import type { SelectOption } from '@/shared/ui/select/model/vm';
import { Select } from '@/shared/ui/select/ui';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
export const MrActionsMenu = withPropsViewModel<
  CloneMergeRequestVM,
  CloneMergeRequestPayload & {
    detail: MergeRequestDetailVM;
  }
>(CloneMergeRequestVM, (props) => {
  const model = props.model;
  return (
    <>
      {(() => {
        const options: SelectOption[] = [];
        const { detail, request } = props;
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
            onSelect:
              actionInProgress !== null || detail.merge.isMerging
                ? undefined
                : detail.showCloseMrDialog,
          });
        }
        if (!options.length) return null;
        return (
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
              menuLabel={t('common.actions')}
              triggerClassName="min-h-8 gap-1.5 rounded-md px-2.5 font-medium text-xs"
              openOnHover
              options={options}
            />
          </div>
        );
      })()}
    </>
  );
});
