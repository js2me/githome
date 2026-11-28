import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type { GithubNavigation } from '../../../model/github/navigation/inbox';

export const GithubPullNavigation = observer(
  ({ model }: { model: GithubNavigation }) => (
    <nav className="grid min-w-0 gap-2" aria-label="GitHub">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          model.submit();
        }}
        className="flex min-w-0 flex-wrap gap-2"
      >
        <input
          ref={model.input}
          className="glass-input min-w-0 flex-1 rounded-lg px-3 py-2 text-sm"
          aria-label={t('forge.jumpToPullRequest')}
          placeholder={t('forge.jumpToPullRequest')}
          value={model.draft}
          onChange={(event) => model.setDraft(event.target.value)}
        />
        <button type="submit" className="glass-control rounded-lg px-3 text-sm">
          {t('forge.go')}
        </button>
      </form>
      {model.tabs.length > 0 && (
        <ul className="flex min-w-0 flex-wrap gap-2">
          {model.tabs.map((tab) => (
            <li
              key={`${tab.repository}#${tab.number}`}
              className="glass-control flex min-w-0 max-w-full rounded-lg"
            >
              <button
                type="button"
                className="min-w-0 truncate px-3 py-2 text-left text-sm"
                aria-current={
                  model.parent.repository === tab.repository &&
                  model.parent.number === tab.number
                    ? 'page'
                    : undefined
                }
                onClick={() =>
                  model.parent.openGithubResource(tab.repository, tab.number)
                }
              >
                {tab.repository} #{tab.number} · {tab.title}
              </button>
              <button
                type="button"
                className="shrink-0 px-2"
                aria-label={t('navigation.closeItem')}
                onClick={() => model.dismiss(tab)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  ),
);
