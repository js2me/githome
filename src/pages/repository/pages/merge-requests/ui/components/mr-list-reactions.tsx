import { withPropsViewModel } from 'mobx-view-model-react';
import { t } from '@/shared/lib/i18n';
import { MrListReactionsVM } from '../../model/mr-list-reactions';

const badges = [
  { name: 'thumbsup', emoji: '👍', label: 'review.like' },
  { name: 'thumbsdown', emoji: '👎', label: 'review.dislike' },
] as const;

export const MrListReactions = withPropsViewModel(
  MrListReactionsVM,
  ({ model }) => {
    const { counts } = model;
    return (
      <>
        {badges.map(({ name, emoji, label }) => {
          const count = counts[name];
          if (count <= 0) return null;
          const description = `${t(label)}: ${count}`;
          return (
            <span
              key={name}
              className="inline-flex items-center gap-1 text-fg-muted text-xs tabular-nums"
              title={description}
            >
              <span className="sr-only">{description}</span>
              <span aria-hidden>{emoji}</span>
              <span aria-hidden>{count}</span>
            </span>
          );
        })}
      </>
    );
  },
);
