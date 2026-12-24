import { For, Show } from 'solid-js';
import { LocalChangesToggle } from '@/features/local-changes/ui';
import { derived } from '@/shared/lib/solid/dom';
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
  const page = derived(() => model.parentViewModel);
  const info = derived(() => page.value.mrInfo);
  const detail = derived(() => info.value.detailView);
  const project = () => page.value.project;
  const connection = () => model.globals.stores.settings.activeConnection;
  return (
    <Show when={detail.value}>
      {(current) => {
        const mergeRequest = () => current().mergeRequest;
        return (
          <RequestHeader
            provider="GitLab"
            mergeRequest={mergeRequest()}
            isMerging={model.merge.isMerging}
            jira={page.value.jiraSummary}
            reactions={<MergeRequestReactions model={info.value.reactions} />}
            diffStats={
              !model.localChanges.active && (
                <MergeRequestDiffStats diff={info.value.gitDiff} />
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
