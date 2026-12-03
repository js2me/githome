import { observer } from 'mobx-react-lite';
import { RequestReactions } from '@/widgets/request-review/ui/components/header/reactions';
import type { GithubPullMetadata } from '../../../../model/github/pull-request/metadata';

export const GithubReactions = observer(
  ({ model }: { model: GithubPullMetadata }) => {
    const { reactions } = model;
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
          Boolean(reactions.data && model.review.account.data?.id != null)
        }
        loadFailed={Boolean(reactions.error && !reactions.data)}
        loading={reactions.isFetching}
        retry={() => void reactions.refetch()}
      />
    );
  },
);
