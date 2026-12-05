import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { createInfiniteGitlabQuery } from '@/shared/api/gitlab/queries/core/create-query';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { RepositoryPageVM } from '../../../model/vm';
import type {
  RepositoryRelease,
  RepositoryTag,
  VersionSection,
} from './version';

export class VersionsPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  readonly tags = this.createList<RepositoryTag>('tags', 'repository/tags');
  readonly releases = this.createList<RepositoryRelease>(
    'releases',
    'releases',
  );

  private createList<T>(section: VersionSection, resource: string) {
    return createInfiniteGitlabQuery<T>({
      globals: this.globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId } = this.parentViewModel;
        if (
          !this.globals.routes.versions.isOpened ||
          projectId === null ||
          this.section !== section
        )
          return false;
        return {
          path: `/projects/${projectId}/${resource}`,
          query: { per_page: 20 },
        };
      },
      queryOptions: { retry: false, staleTime: 30_000 },
    });
  }

  get section(): VersionSection {
    return this.globals.query.data.tab === 'releases' ? 'releases' : 'tags';
  }

  sectionHref(section: VersionSection) {
    return this.globals.routes.versions.createUrl(
      { projectId: this.parentViewModel.projectIdParam },
      { tab: section === 'releases' ? section : null },
      { mergeQuery: false },
    );
  }

  entryHref(tag: string) {
    const projectUrl = this.parentViewModel.selectedProject?.web_url;
    const url = projectUrl && parseWebUrl(projectUrl);
    if (!url) return undefined;

    url.pathname = `${url.pathname.replace(/\/+$/, '')}/-/${this.section}/${encodeURIComponent(tag)}`;
    url.search = '';
    url.hash = '';
    return url.href;
  }
}
