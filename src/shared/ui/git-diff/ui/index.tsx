import { CodeNavigation } from '@/shared/ui/code-navigation/ui';
import { revisionSource } from '../model/code-navigation';
import type { GitDiffProps } from '../model/vm';
import { useDiffSearchRegistrationOptional } from './components/diff-search';
import { GitDiffView } from './components/git-diff-view';

export const GitDiff = (props: GitDiffProps) => {
  const searchRegistration = useDiffSearchRegistrationOptional();
  const {
    markdownScope,
    navigationProjectId,
    headRef,
    baseRef,
    mergeRequestIid,
    mergeRequestVersionId,
  } = props;
  const connection = markdownScope?.connection;
  const project = markdownScope?.projectId;
  const view = (
    <GitDiffView {...props} searchRegistration={searchRegistration} />
  );
  if (!connection || !project || !navigationProjectId) return view;
  const scope = JSON.stringify([
    connection.id,
    connection.credentialsRevision,
    connection.gitlabUrl,
    project,
    navigationProjectId,
    headRef,
    baseRef,
    mergeRequestIid,
    mergeRequestVersionId,
  ]);
  // A commit's parent is in the source fork. A merge request compares
  // the source commit against the target project's merge base.
  const baseProject =
    mergeRequestIid === undefined ? navigationProjectId : project;
  return (
    <CodeNavigation
      scope={scope}
      createSources={() => ({
        head: headRef
          ? revisionSource(
              connection,
              navigationProjectId,
              headRef,
              props.changes
                .filter((change) => !change.deleted_file)
                .map((change) => change.new_path),
              project === navigationProjectId ? mergeRequestIid : undefined,
              mergeRequestVersionId,
            )
          : undefined,
        base: baseRef
          ? revisionSource(
              connection,
              baseProject,
              baseRef,
              props.changes
                .filter((change) => !change.new_file)
                .map((change) => change.old_path),
            )
          : undefined,
      })}
    >
      {view}
    </CodeNavigation>
  );
};
