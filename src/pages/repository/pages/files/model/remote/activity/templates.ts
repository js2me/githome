import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import {
  type FileTemplate,
  fileTemplateId,
  listFileTemplates,
  loadFileTemplate,
  type TemplateKind,
} from '@/shared/api/gitlab/endpoints/repository/activity/templates';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

export function fileTemplateKind(path: string): TemplateKind | undefined {
  switch (path.split('/').at(-1)) {
    case '.gitignore':
      return 'gitignores';
    case '.gitlab-ci.yml':
      return 'gitlab_ci_ymls';
    case 'Dockerfile':
      return 'dockerfiles';
    case 'LICENSE':
      return 'licenses';
  }
}

export class FileTemplates {
  @observableRef accessor choices: FileTemplate[] = [];
  @observable accessor selected = '';
  @observable accessor content = '';
  @observable accessor loading = false;
  @observable accessor failed = false;
  private controller?: AbortController;

  constructor(
    private readonly connection: GitLabConnection,
    private readonly projectId: number,
    private readonly kind: TemplateKind,
  ) {}

  dispose() {
    this.controller?.abort();
  }

  @actionBound async load(key = '') {
    this.dispose();
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.selected = key;
    this.content = '';
    this.failed = false;
    this.loading = true;
    const template = this.choices.find((item) => fileTemplateId(item) === key);
    try {
      if (template) {
        const content = await loadFileTemplate(
          this.connection,
          this.projectId,
          this.kind,
          template,
          signal,
        );
        if (!signal.aborted)
          runInAction(() => {
            this.content = content;
          });
      } else if (!this.choices.length) {
        const items = await listFileTemplates(
          this.connection,
          this.projectId,
          this.kind,
          signal,
        );
        if (!signal.aborted)
          runInAction(() => {
            this.choices = items;
          });
      }
    } catch {
      if (!signal.aborted)
        runInAction(() => {
          this.failed = true;
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.loading = false;
        });
    }
  }
}
