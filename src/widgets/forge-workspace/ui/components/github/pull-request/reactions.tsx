import { RequestReactions } from '@/widgets/request-review/ui/components/header/reactions';
import type { GithubPullMetadata } from '../../../../model/github/pull-request/metadata';
export const GithubReactions = ({ model }: { model: GithubPullMetadata }) => {
  return (
    <RequestReactions
      read={(name) => {
        const content = name === 'thumbsup' ? '+1' : '-1';
        return {
          count: model.voteCount(content),
          selected: Boolean(model.vote(content)),
        };
      }}
      toggle={(name) => void model.react(name === 'thumbsup' ? '+1' : '-1')}
      canReact={
        !model.busy &&
        Boolean(model.reactions.data && model.review.account.data?.id != null)
      }
      loadFailed={Boolean(model.reactions.error && !model.reactions.data)}
      loading={model.reactions.isFetching}
      retry={() => void model.reactions.refetch()}
    />
  );
};
