import { FolderCode, Xmark } from '@gravity-ui/icons';
import { observer } from 'mobx-react-lite';
import { t } from '@/shared/lib/i18n';
import type {
  GithubNavigation,
  GithubTab,
} from '../../../model/github/navigation/inbox';

export const GithubWorkspaceTree = observer(
  ({ model, onClose }: { model: GithubNavigation; onClose: () => void }) => {
    const groups = new Map<string, GithubTab[]>();
    for (const tab of model.tabs) {
      const repository = tab.repository.toLowerCase();
      const tabs = groups.get(repository);
      if (tabs) tabs.push(tab);
      else groups.set(repository, [tab]);
    }
    return (
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {[...groups].map(([key, tabs]) => {
          const repository = tabs[0].repository;
          return (
            <li key={key} className="min-w-0">
              <button
                type="button"
                className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-left font-semibold text-fg-muted text-xs hover:bg-[var(--glass-hover)] hover:text-brand"
                onClick={() => {
                  onClose();
                  model.parent.openGithubResource(repository, null);
                }}
              >
                <FolderCode className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{repository}</span>
              </button>
              <ul className="m-0 ml-2.5 list-none space-y-0.5 border-[var(--glass-border)] border-l pl-1.5">
                {tabs.map((tab) => (
                  <li
                    key={tab.number}
                    className="flex min-w-0 rounded-lg hover:bg-[var(--glass-hover)]"
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 cursor-pointer truncate rounded-lg px-2 py-1.5 text-left text-sm aria-[current=page]:text-brand"
                      aria-current={model.isCurrent(tab) ? 'page' : undefined}
                      onClick={() => {
                        onClose();
                        model.select(tab);
                      }}
                    >
                      {tab.title}
                    </button>
                    <button
                      type="button"
                      className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md text-fg-muted hover:text-fg-default"
                      aria-label={t('navigation.close', { v1: tab.title })}
                      onClick={() => {
                        if (model.tabs.length === 1) onClose();
                        model.dismiss(tab);
                      }}
                    >
                      <Xmark className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    );
  },
);
