import type { GithubRepositoryModel } from '../../../model/github/repository';
import { GithubPullRequestList } from './pull-request-list';
export const GithubRepository = ({
  model,
}: {
  model: GithubRepositoryModel;
}) => {
  return (
    <>
      <h1 class="break-words font-bold text-xl">{model.scope?.repository}</h1>
      <GithubPullRequestList model={model} />
    </>
  );
};
