import { withPropsViewModel } from 'mobx-view-model-react';
import { toggleIssueAward } from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueAward } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { IssueReactionsVM } from '../../../../model/detail/sidebar/issue-reactions';
import { IssueError } from '../../issue-error';

const glyphs: Record<string, string> = {
  thumbsup: '👍',
  thumbsdown: '👎',
  heart: '❤️',
  tada: '🎉',
  eyes: '👀',
  rocket: '🚀',
};

export const IssueReactions = withPropsViewModel(
  IssueReactionsVM,
  ({ model, scope, target, viewerId }) => {
    const { awards, action, emoji, setEmoji } = model;
    const { connection } = scope;
    const groups = new Map<string, IssueAward[]>([
      ['thumbsup', []],
      ['thumbsdown', []],
    ]);
    for (const award of awards.data ?? []) {
      const group = groups.get(award.name);
      if (group) group.push(award);
      else groups.set(award.name, [award]);
    }
    const toggle = (name: string) => {
      if (viewerId == null || !awards.data || awards.loading) return;
      const mine = groups.get(name)?.find(({ user }) => user.id === viewerId);
      void action.run<unknown>(
        () => toggleIssueAward(connection, target, name, mine?.id),
        () => {
          setEmoji('');
          awards.reload();
        },
      );
    };

    return (
      <section className="glass-panel issue-card space-y-2">
        <h2 className="font-semibold text-sm">{t('issues.reactions')}</h2>
        <div className="flex flex-wrap gap-2">
          {[...groups].map(([name, group]) => (
            <button
              type="button"
              key={name}
              className="glass-control issue-button aria-pressed:border-brand aria-pressed:text-brand"
              aria-label={`:${name}: ${group.length}`}
              aria-pressed={group.some(({ user }) => user.id === viewerId)}
              title={group.map(({ user }) => user.name).join(', ') || name}
              disabled={
                awards.loading ||
                !awards.data ||
                viewerId == null ||
                action.pending
              }
              onClick={() => toggle(name)}
            >
              {Object.hasOwn(glyphs, name) ? glyphs[name] : `:${name}:`}{' '}
              {group.length}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (/^[\w+-]+$/.test(emoji)) toggle(emoji);
          }}
        >
          <input
            className="glass-input issue-input w-full"
            placeholder=":heart:"
            aria-label={t('issues.emoji')}
            value={emoji}
            onChange={(event) =>
              setEmoji(event.target.value.replace(/:/g, '').trim())
            }
          />
          <button
            className="glass-control issue-button"
            type="submit"
            disabled={
              !emoji ||
              !awards.data ||
              viewerId == null ||
              awards.loading ||
              action.pending
            }
            aria-label={t('issues.addReaction')}
          >
            +
          </button>
        </form>
        <IssueError error={awards.error} retry={awards.reload} />
        <IssueError error={action.error} />
      </section>
    );
  },
);
