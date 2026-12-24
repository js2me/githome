import { For, Show } from 'solid-js';
import { LocalChangesToggle } from '@/features/local-changes/ui';
import { RequestHeader } from '@/widgets/request-review/ui/components/header/request-header';
import type { MergeRequestDetailVM } from '../../../../model/merge-request-detail';
import { MrLifecycleActions } from '../lifecycle/mr-lifecycle-actions';
import { MergeRequestDiffStats } from './merge-request-diff-stats';
import { MergeRequestReactions } from './merge-request-reactions';
import { MrActionsMenu } from './mr-actions-menu';
export const MergeRequestHeader = ({
  model,
}: {
  model: MergeRequestDetailVM;
}) => {
  const info = () => model.parentViewModel.mrInfo;
  const detail = () => info().detailView;
  const project = () => model.parentViewModel.project;
  const connection = () => model.globals.stores.settings.activeConnection;
  return (
    <Show when={detail()}>
      {(current) => {
        const mergeRequest = () => current().mergeRequest;
        return (
          <RequestHeader
            provider="GitLab"
            mergeRequest={mergeRequest()}
            isMerging={model.merge.isMerging}
            jira={model.parentViewModel.jiraSummary}
            reactions={<MergeRequestReactions model={info().reactions} />}
            diffStats={
              !model.localChanges.active && (
                <MergeRequestDiffStats diff={info().gitDiff} />
              )
            }
            branchActions={<LocalChangesToggle model={model.localChanges} />}
            actions={
              <For each={[`lifecycle-${mergeRequest().web_url}`]}>
                {() => <MrLifecycleActions model={model} />}
              </For>
            }
            trailingActions={
              <For
                each={[
                  `${connection()?.id}:${model.parentViewModel.projectId}:${mergeRequest().iid}`,
                ]}
              >
                {() => (
                  <MrActionsMenu
                    context={
                      project() && connection()
                        ? {
                            project: project()!,
                            connection: connection()!,
                          }
                        : null
                    }
                    detail={model}
                    request={mergeRequest()}
                  />
                )}
              </For>
            }
          />
        );
      }}
    </Show>
  );
};
