import { GitLabApiError } from '@/shared/api/gitlab/client';
import type { GitLabProjectDC } from '@/shared/api/gitlab/data-contracts';
import {
  listTemplates,
  type MergeRequestTemplate,
  readTemplate,
  templateId,
} from '@/shared/api/gitlab/endpoints/merge-requests/management/templates';
import { getProject } from '@/shared/api/gitlab/endpoints/projects/get-project';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';

export interface DescriptionTemplate {
  id: string;
  name: string;
  read: () => Promise<string>;
}

interface TemplateCatalog {
  choices: DescriptionTemplate[];
  preferred?: DescriptionTemplate;
  autoClose?: boolean;
}

// Template reads are optional. A hung GitLab server must not permanently
// block saving a merge request. Give each later selection a fresh deadline.
const readSignal = (signal: AbortSignal) =>
  AbortSignal.any([signal, AbortSignal.timeout(15_000)]);

// The target owns the template library, even though the create endpoint
// belongs to the source project. Keep completed requests in this dialog only.
export class TemplateLibrary {
  private readonly catalogs = new Map<number, Promise<TemplateCatalog>>();

  constructor(
    private readonly connection: GitLabConnection,
    private readonly project: GitLabProjectDC,
  ) {}

  forProject(id: number, signal: AbortSignal) {
    const known = this.catalogs.get(id);
    if (known) return known;
    const request = this.load(id, signal).catch((error) => {
      this.catalogs.delete(id);
      throw error;
    });
    this.catalogs.set(id, request);
    return request;
  }

  private choice(
    projectId: number,
    item: MergeRequestTemplate,
    signal: AbortSignal,
  ) {
    let content: Promise<string> | undefined;
    const read = () => {
      content ??= readTemplate(
        this.connection,
        projectId,
        item,
        readSignal(signal),
      ).catch((error) => {
        content = undefined;
        throw error;
      });
      return content;
    };
    return {
      id: `${projectId}:${templateId(item)}`,
      name: item.name || item.key,
      read,
    };
  }

  private async load(
    id: number,
    signal: AbortSignal,
  ): Promise<TemplateCatalog> {
    const deadline = readSignal(signal);
    const [project, result] = await Promise.all([
      id === this.project.id
        ? this.project
        : getProject(this.connection, id, deadline, 'no-store'),
      listTemplates(this.connection, id, deadline).catch((error) => {
        if (
          error instanceof GitLabApiError &&
          [403, 404].includes(error.status)
        )
          return [];
        return { error };
      }),
    ]);
    signal.throwIfAborted();
    if (project.id !== id) throw new Error('Wrong template project');
    const setting = project.merge_requests_template;
    if ('error' in result && !setting?.trim()) throw result.error;
    const files = Array.isArray(result) ? result : [];
    const choices: DescriptionTemplate[] = files.map((file) =>
      this.choice(id, file, signal),
    );
    // GitLab orders inherited templates by priority. Never sort before finding Default.md.
    let preferred = choices.find((item) =>
      /^default(?:\.md)?$/i.test(item.name),
    );
    if (setting?.trim()) {
      preferred = {
        id: `${id}:setting`,
        name: t('mrManage.projectTemplate'),
        read: async () => setting,
      };
      choices.unshift(preferred);
    }
    return {
      choices,
      preferred,
      autoClose: project.autoclose_referenced_issues,
    };
  }
}
