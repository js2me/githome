import { withPropsViewModel } from 'mobx-view-model-solid';
import { toggleIssueAward } from '@/shared/api/gitlab/endpoints/issues/activity';
import type { IssueAward } from '@/shared/api/gitlab/endpoints/issues/contracts';
import { t } from '@/shared/lib/i18n';
import { derived } from '@/shared/lib/solid/dom';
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
export const IssueReactions = withPropsViewModel(IssueReactionsVM, (_props) => {
  const model = _props.model;
  const groups = derived(
    () =>
      new Map<string, IssueAward[]>([
        ['thumbsup', []],
        ['thumbsdown', []],
      ]),
  );
  for (const award of model.awards.data ?? []) {
    const group = groups.value.get(award.name);
    if (group) group.push(award);
    else groups.value.set(award.name, [award]);
  }
  const toggle = (name: string) => {
    if (_props.viewerId == null || !model.awards.data || model.awards.loading)
      return;
    const mine = groups.value
      .get(name)
      ?.find(({ user }) => user.id === _props.viewerId);
    void model.action.run<unknown>(
      () =>
        toggleIssueAward(
          _props.scope.connection,
          _props.target,
          name,
          mine?.id,
        ),
      () => {
        model.setEmoji('');
        model.awards.reload();
      },
    );
  };
  return (
    <section class="glass-panel issue-card space-y-2">
      <h2 class="font-semibold text-sm">{t('issues.reactions')}</h2>
      <div class="flex flex-wrap gap-2">
        {[...groups.value].map(([name, group]) => (
          <button
            type="button"
            class="glass-control issue-button aria-pressed:border-brand aria-pressed:text-brand"
            aria-label={`:${name}: ${group.length}`}
            aria-pressed={group.some(({ user }) => user.id === _props.viewerId)}
            title={group.map(({ user }) => user.name).join(', ') || name}
            disabled={
              model.awards.loading ||
              !model.awards.data ||
              _props.viewerId == null ||
              model.action.pending
            }
            onClick={() => toggle(name)}
          >
            {Object.hasOwn(glyphs, name) ? glyphs[name] : `:${name}:`}{' '}
            {group.length}
          </button>
        ))}
      </div>
      <form
        class="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (/^[\w+-]+$/.test(model.emoji)) toggle(model.emoji);
        }}
      >
        <input
          class="glass-input issue-input w-full"
          placeholder=":heart:"
          aria-label={t('issues.emoji')}
          value={model.emoji}
          onInput={(event) =>
            model.setEmoji(event.target.value.replace(/:/g, '').trim())
          }
        />
        <button
          class="glass-control issue-button"
          type="submit"
          disabled={
            !model.emoji ||
            !model.awards.data ||
            _props.viewerId == null ||
            model.awards.loading ||
            model.action.pending
          }
          aria-label={t('issues.addReaction')}
        >
          +
        </button>
      </form>
      <IssueError error={model.awards.error} retry={model.awards.reload} />
      <IssueError error={model.action.error} />
    </section>
  );
});
