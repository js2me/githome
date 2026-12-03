import { observer } from 'mobx-react-lite';
import type { GithubRepositoryModel } from '../../../model/github/repository';
import { GithubPullRequestList } from './pull-request-list';

export const GithubRepository = observer(
  ({ model }: { model: GithubRepositoryModel }) => (
    <>
      <h1 className="break-words font-bold text-xl">
        {model.scope?.repository}
      </h1>
      <GithubPullRequestList model={model} />
    </>
  ),
);
