import { withPropsViewModel } from 'mobx-view-model-solid';
import { t } from '@/shared/lib/i18n';
import { MrListReactionsVM } from '../../model/mr-list-reactions';

const badges = [
  {
    name: 'thumbsup',
    emoji: '👍',
    label: 'review.like',
  },
  {
    name: 'thumbsdown',
    emoji: '👎',
    label: 'review.dislike',
  },
] as const;
export const MrListReactions = withPropsViewModel(
  MrListReactionsVM,
  ({ model }) => {
    return (
      <>
        {badges.map(({ name, emoji, label }) => {
          const count = model.counts[name];
          if (count <= 0) return null;
          const description = `${t(label)}: ${count}`;
          return (
            <span
              class="inline-flex items-center gap-1 text-fg-muted text-xs tabular-nums"
              title={description}
            >
              <span class="sr-only">{description}</span>
              <span aria-hidden="true">{emoji}</span>
              <span aria-hidden="true">{count}</span>
            </span>
          );
        })}
      </>
    );
  },
);
