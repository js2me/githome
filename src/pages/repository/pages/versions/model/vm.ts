import { actionBound, observable, observableRef, runInAction } from 'mobx';
import { projectResourceLinks } from '@/features/workspace-navigation/model/links/project-resource';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  createGitlabQuery,
  createInfiniteGitlabQuery,
} from '@/shared/api/gitlab/queries/core/create-query';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { parseWebUrl } from '@/shared/lib/gitlab/links/gitlab-url';
import type { RepositoryPageVM } from '../../../model/vm';
import type {
  RepositoryRelease,
  RepositoryTag,
  TagOrder,
  TagSort,
  VersionSection,
} from './version';

export class VersionsPageVM extends WorkspaceVM<{}, RepositoryPageVM> {
  @observableRef private accessor draftContext:
    | {
        section: VersionSection;
        projectId: number;
        defaultBranch: string;
        connection: GitLabConnection;
      }
    | undefined;

  @observableRef private accessor preview:
    | {
        tag: string;
        projectId: number;
        accountId: string;
        section: VersionSection;
      }
    | undefined;

  @observable private accessor draftTagSearch: string | undefined;
  private searchTimer?: ReturnType<typeof setTimeout>;

  protected willMount() {
    this.unmountSignal.addEventListener(
      'abort',
      () => clearTimeout(this.searchTimer),
      {
        once: true,
      },
    );
  }

  readonly tags = this.createList<RepositoryTag>('tags', 'repository/tags');
  readonly releases = this.createList<RepositoryRelease>(
    'releases',
    'releases',
  );

  readonly tag = createGitlabQuery<RepositoryTag>({
    globals: this.globals,
    abortSignal: this.unmountSignal,
    params: () => {
      const { projectId } = this.parentViewModel;
      const tag = this.previewTag ?? this.selectedTag;
      if (!this.globals.routes.versions.isOpened || projectId === null || !tag)
        return false;
      return {
        path: `/projects/${projectId}/repository/tags/${encodeURIComponent(tag)}`,
      };
    },
    queryOptions: { retry: false, staleTime: 30_000 },
  });

  private createList<T>(section: VersionSection, resource: string) {
    return createInfiniteGitlabQuery<T>({
      globals: this.globals,
      abortSignal: this.unmountSignal,
      params: () => {
        const { projectId } = this.parentViewModel;
        if (
          !this.globals.routes.versions.isOpened ||
          projectId === null ||
          this.section !== section ||
          this.selectedTag
        )
          return false;
        return {
          path: `/projects/${projectId}/${resource}`,
          query:
            section === 'tags'
              ? {
                  per_page: 20,
                  search: this.tagSearch || undefined,
                  order_by: this.tagSort.order,
                  sort: this.tagSort.direction,
                }
              : { per_page: 20 },
        };
      },
      queryOptions: { retry: false, staleTime: 30_000 },
    });
  }

  get project() {
    return this.parentViewModel.selectedProject;
  }

  get canCreate() {
    return Boolean(
      this.project && this.globals.stores.settings.activeConnection,
    );
  }

  get creation() {
    const context = this.draftContext;
    const connection = this.globals.stores.settings.activeConnection;
    return context &&
      context.projectId === this.project?.id &&
      context.connection.id === connection?.id &&
      context.connection.credentialsRevision === connection.credentialsRevision
      ? context
      : undefined;
  }

  @actionBound
  openCreation() {
    const project = this.project;
    const connection = this.globals.stores.settings.activeConnection;
    if (!project || !connection) return;
    this.draftContext = {
      section: this.section,
      projectId: project.id,
      defaultBranch: project.default_branch ?? '',
      connection,
    };
  }

  @actionBound
  closeCreation() {
    this.draftContext = undefined;
  }

  @actionBound
  finishCreation() {
    const context = this.creation;
    this.closeCreation();
    if (context && (this.selectedTag || this.section !== context.section))
      this.openSection(context.section);
  }

  get section(): VersionSection {
    return this.globals.query.data.tab === 'releases' ? 'releases' : 'tags';
  }

  get selectedTag() {
    return this.section === 'tags' ? this.globals.query.data.tag : undefined;
  }

  get previewTag() {
    const preview = this.preview;
    return preview &&
      preview.section === this.section &&
      preview.projectId === this.parentViewModel.projectId &&
      preview.accountId === this.globals.stores.settings.activeConnection?.id
      ? preview.tag
      : undefined;
  }

  @actionBound
  openTagPreview(tag: string) {
    const projectId = this.parentViewModel.projectId;
    const accountId = this.globals.stores.settings.activeConnection?.id;
    if (projectId !== null && accountId)
      this.preview = { tag, projectId, accountId, section: this.section };
  }

  @actionBound
  closeTagPreview() {
    this.preview = undefined;
  }

  readonly bindTagPreview = (node: HTMLDialogElement | null) => {
    if (node && !node.open) node.showModal();
  };

  get tagSearch() {
    return this.globals.query.data.tagSearch?.trim() ?? '';
  }

  get tagSearchValue() {
    return this.draftTagSearch ?? this.tagSearch;
  }

  get tagSort(): TagSort {
    const { tagOrder, tagSort } = this.globals.query.data;
    return {
      order: tagOrder === 'name' ? 'name' : 'updated',
      direction: tagSort === 'asc' ? 'asc' : 'desc',
    };
  }

  @actionBound
  setTagSearch(value: string) {
    const projectId = this.parentViewModel.projectId;
    const connection = this.globals.stores.settings.activeConnection;
    this.draftTagSearch = value;
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      runInAction(() => {
        if (
          this.globals.routes.versions.isOpened &&
          this.section === 'tags' &&
          !this.selectedTag &&
          this.parentViewModel.projectId === projectId &&
          this.globals.stores.settings.activeConnection?.id === connection?.id
        ) {
          this.globals.query.update(
            { tagSearch: value.trim() || null },
            { replace: true },
          );
        }
        this.draftTagSearch = undefined;
      });
    }, 220);
  }

  @actionBound
  toggleTagSort(order: TagOrder) {
    const current = this.tagSort;
    const direction =
      current.order === order
        ? current.direction === 'asc'
          ? 'desc'
          : 'asc'
        : order === 'name'
          ? 'asc'
          : 'desc';
    this.globals.query.update(
      {
        tagOrder: order === 'updated' ? null : order,
        tagSort: direction === 'desc' ? null : direction,
      },
      { replace: true },
    );
  }

  @actionBound
  openSection(section: VersionSection) {
    this.closeTagPreview();
    clearTimeout(this.searchTimer);
    this.draftTagSearch = undefined;
    void this.globals.routes.versions.open(
      { projectId: this.parentViewModel.projectIdParam },
      {
        mergeQuery: false,
        query: { tab: section === 'releases' ? section : null },
      },
    );
  }

  sectionHref(section: VersionSection, tag?: string) {
    return this.globals.routes.versions.createUrl(
      { projectId: this.parentViewModel.projectIdParam },
      { tab: section === 'releases' ? section : null, tag: tag ?? null },
      { mergeQuery: false },
    );
  }

  @actionBound
  commitHref(commit: RepositoryTag['commit']) {
    const { project } = this;
    const connection = this.globals.stores.settings.activeConnection;
    if (!project || !connection) return undefined;
    return projectResourceLinks(this.globals, {
      projectId: project.id,
      projectPath: project.path_with_namespace,
      connection,
    }).commit(commit.id ?? commit.short_id);
  }

  entryHref(tag: string) {
    const projectUrl = this.project?.web_url;
    const url = projectUrl && parseWebUrl(projectUrl);
    if (!url) return undefined;

    url.pathname = `${url.pathname.replace(/\/+$/, '')}/-/${this.section}/${encodeURIComponent(tag)}`;
    url.search = '';
    url.hash = '';
    return url.href;
  }
}
