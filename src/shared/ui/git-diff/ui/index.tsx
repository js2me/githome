import { createMemo, Show } from 'solid-js';
import { CodeNavigation } from '@/shared/ui/code-navigation/ui';
import { revisionSource } from '../model/code-navigation';
import type { GitDiffProps } from '../model/vm';
import { useDiffSearchRegistrationOptional } from './components/diff-search/diff-search-context';
import { GitDiffView } from './components/git-diff-view';
export const GitDiff = (props: GitDiffProps) => {
  const searchRegistration = useDiffSearchRegistrationOptional();

  const view = () => (
    <GitDiffView {...props} searchRegistration={searchRegistration} />
  );
  const scope = createMemo(() => {
    const { connection, projectId } = props.markdownScope ?? {};
    if (!connection || !projectId || !props.navigationProjectId) return;
    return JSON.stringify([
      connection.id,
      connection.credentialsRevision,
      connection.gitlabUrl,
      projectId,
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
            : props.markdownScope!.projectId!;
        return (
          <CodeNavigation
            scope={scope()}
            createSources={() => ({
              head: props.headRef
                ? revisionSource(
                    props.markdownScope!.connection!,
                    props.navigationProjectId!,
                    props.headRef,
                    props.changes
                      .filter((change) => !change.deleted_file)
                      .map((change) => change.new_path),
                    props.markdownScope?.projectId ===
                      props.navigationProjectId!
                      ? props.mergeRequestIid
                      : undefined,
                    props.mergeRequestVersionId,
                  )
                : undefined,
              base: props.baseRef
                ? revisionSource(
                    props.markdownScope!.connection!,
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
