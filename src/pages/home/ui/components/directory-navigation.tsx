import { useViewModel } from 'mobx-view-model-solid';
import { For } from 'solid-js';
import { t } from '@/shared/lib/i18n';
import { CodePullRequest, FolderCode, Folders } from '@/shared/lib/solid/icons';
import { HomePageVM } from '../../model/vm';

const items = [
  ['requests', 'common.mergeRequests', CodePullRequest],
  ['projects', 'home.projects', FolderCode],
  ['groups', 'home.groups', Folders],
] as const;

export function DirectoryNavigation() {
  const model = useViewModel(HomePageVM);
  const menu = model.groups.filter;
  return (
    <nav aria-label={t('workbench.home')} class="home-directory-navigation">
      <For each={items}>
        {([key, label, Icon]) => (
          <button
            type="button"
            aria-label={t(label)}
            aria-pressed={menu.section === key}
            data-home-view={key}
            onClick={() => {
              menu.show(key);
              window.scrollTo({ top: 0 });
            }}
          >
            <Icon aria-hidden="true" className="size-4" />
            {key === 'requests' ? 'MR' : t(label)}
          </button>
        )}
      </For>
    </nav>
  );
}
