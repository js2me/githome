import { createMemo, Show } from 'solid-js';
import { derived } from '@/shared/lib/solid/dom';
import { CodeNavigation } from '@/shared/ui/code-navigation/ui';
import { revisionSource } from '../model/code-navigation';
import type { GitDiffProps } from '../model/vm';
import { useDiffSearchRegistrationOptional } from './components/diff-search/diff-search-context';
import { GitDiffView } from './components/git-diff-view';
export const GitDiff = (props: GitDiffProps) => {
  const searchRegistration = useDiffSearchRegistrationOptional();
  const connection = derived(() => props.markdownScope?.connection);
  const project = derived(() => props.markdownScope?.projectId);
  const view = () => (
    <GitDiffView {...props} searchRegistration={searchRegistration} />
  );
  const scope = createMemo(() => {
    if (!connection.value || !project.value || !props.navigationProjectId)
      return;
    return JSON.stringify([
      connection.value.id,
      connection.value.credentialsRevision,
      connection.value.gitlabUrl,
      project.value,
      props.navigationProjectId,
      props.headRef,
      props.baseRef,
      props.mergeRequestIid,
      props.mergeRequestVersionId,
    ]);
  });
  return (
    <Show when={scope()} fallback={view()}>
      {(scope) => {
        // A commit's parent is in the source fork. A merge request compares
        // the source commit against the target project's merge base.
        const baseProject =
          props.mergeRequestIid === undefined
            ? props.navigationProjectId!
            : project.value!;
        return (
          <CodeNavigation
            scope={scope()}
            createSources={() => ({
              head: props.headRef
                ? revisionSource(
                    connection.value!,
                    props.navigationProjectId!,
                    props.headRef,
                    props.changes
                      .filter((change) => !change.deleted_file)
                      .map((change) => change.new_path),
                    project.value === props.navigationProjectId!
                      ? props.mergeRequestIid
                      : undefined,
                    props.mergeRequestVersionId,
                  )
                : undefined,
              base: props.baseRef
                ? revisionSource(
                    connection.value!,
                    baseProject,
                    props.baseRef,
                    props.changes
                      .filter((change) => !change.new_file)
                      .map((change) => change.old_path),
                  )
                : undefined,
            })}
          >
            {view()}
          </CodeNavigation>
        );
      }}
    </Show>
  );
};
