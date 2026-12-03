import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import { RequestReactions } from '@/widgets/request-review/ui/components/header/reactions';
import type { MergeRequestReactions as ReactionsModel } from '../../../../model/reactions/merge-request-reactions';

export const MergeRequestReactions = observer(
  ({ model }: { model: ReactionsModel }) => (
    <RequestReactions
      read={(name) => model.getReaction(name)}
      toggle={(name) => void model.toggle(name)}
      canReact={model.canReact}
      loadFailed={Boolean(model.query.error && !model.query.data)}
      loading={model.query.isFetching}
      retry={() => void model.query.refetch()}
      saveError={model.saveFailed ? t('review.reactionSaveError') : null}
    />
  ),
);
