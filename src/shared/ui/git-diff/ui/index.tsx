import type { GitDiffProps } from '../model/vm';
import { useDiffSearchRegistrationOptional } from './components/diff-search';
import { GitDiffView } from './components/git-diff-view';

export const GitDiff = (props: GitDiffProps) => {
  const searchRegistration = useDiffSearchRegistrationOptional();
  return <GitDiffView {...props} searchRegistration={searchRegistration} />;
};
