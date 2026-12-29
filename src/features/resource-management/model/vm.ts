import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  importArchive,
  projectImportStatus,
} from '@/shared/api/gitlab/endpoints/administration/import';
import {
  getResource,
  manageResource,
  type Operation,
  operations,
  type Resource,
  type ResourceKind,
} from '@/shared/api/gitlab/endpoints/projects/management';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { buildFields } from './fields';
import { ResourceTools } from './tools';

export type Choice =
  | Operation
  | 'export'
  | 'mirrors'
  | 'pull'
  | 'importProject'
  | 'importGroup';
export type Subject = { kind: ResourceKind; id: number };
function invalidate(connection: GitLabConnection) {
  const identity = gitlabConnectionKey(connection);
  void queryClient.invalidateQueries({
    predicate: ({ queryKey: key }) => {
      if (!identity.every((part, i) => key[i + 1] === part)) return false;
      if (key[0] === 'gitlab-rest')
        return /^\/(?:projects|users\/\d+\/contributed_projects)$/.test(
          String(key[4]),
        );
      return [
        'gitlab-project-details',
        'group-contents',
        'group-overview',
        'frecent-projects',
      ].includes(String(key[0]));
    },
  });
}

export class ResourceVM extends WorkspaceVM<{
  connection: GitLabConnection;
  subject?: Subject;
  close: () => void;
}> {
  @observableRef accessor resource: Resource | undefined;
  @observable accessor error = '';
  @observable accessor busy = false;
  @observable accessor success = '';
  @observable accessor confirmation = '';
  @observableRef accessor tools: ResourceTools | undefined;
  @observable accessor importedProject: number | undefined;
  @observable accessor action: Choice = 'createProject';
  @computed get choices(): Choice[] {
    const list: Choice[] = operations(this.resource);
    if (
      !this.resource ||
      (this.resource.kind === 'groups' &&
        !this.resource.pending &&
        !this.resource.archived)
    )
      list.push('importProject', 'importGroup');
    if (this.resource && !this.resource.pending) {
      list.push('export');
      if (this.resource.kind === 'projects' && !this.resource.archived)
        list.push('mirrors', 'pull');
    }
    return list;
  }
  @actionBound select(action: Choice) {
    this.tools = undefined;
    if (
      this.resource &&
      (action === 'export' || action === 'mirrors' || action === 'pull')
    ) {
      this.tools = new ResourceTools(
        {
          connection: this.payload.connection,
          resource: this.resource,
          signal: this.unmountSignal,
        },
        (task) => this.run(task),
      );
      if (action === 'mirrors') void this.tools.refresh();
      if (action === 'pull') void this.tools.refreshPull();
    }
    this.action = action;
    this.confirmation = '';
    this.error = '';
  }
  @actionBound confirm(value: string) {
    this.confirmation = value;
  }
  protected willMount() {
    if (this.payload.subject) void this.load();
  }
  private async run(task: () => Promise<void>) {
    if (this.busy) return;
    runInAction(() => {
      this.busy = true;
      this.error = '';
    });
    try {
      await task();
    } catch (error) {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.error = error instanceof Error ? error.message : String(error);
        });
    } finally {
      if (!this.unmountSignal.aborted)
        runInAction(() => {
          this.busy = false;
        });
    }
  }
  @actionBound load() {
    const { connection, subject } = this.payload;
    if (!subject) return;
    return this.run(async () => {
      const data = await getResource(
        connection,
        subject.kind,
        subject.id,
        this.unmountSignal,
      );
      this.unmountSignal.throwIfAborted();
      if (data.id !== subject.id) throw new Error(t('management.changed'));
      runInAction(() => {
        this.resource = data;
        this.select(this.choices[0]);
      });
    });
  }
  @actionBound checkImport() {
    const id = this.importedProject;
    if (!id) return;
    return this.run(async () => {
      const status = await projectImportStatus(
        this.payload.connection,
        id,
        this.unmountSignal,
      );
      runInAction(() => {
        this.success = `#${id} · ${status}`;
      });
    });
  }
  private upload(kind: ResourceKind, form: FormData) {
    const { connection } = this.payload;
    return this.run(async () => {
      const id = await importArchive(
        connection,
        kind,
        form,
        this.unmountSignal,
      );
      invalidate(connection);
      if (this.unmountSignal.aborted) return;
      runInAction(() => {
        this.importedProject = kind === 'projects' ? id : undefined;
        this.success =
          t(
            kind === 'groups'
              ? 'management.groupAccepted'
              : 'management.importAccepted',
          ) + (id ? ` #${id}` : '');
      });
    });
  }
  @actionBound submit(form: FormData) {
    const { connection, close } = this.payload;
    const { resource, action, confirmation } = this;
    if (action === 'export' || action === 'mirrors' || action === 'pull')
      return;
    if (action === 'importGroup' || action === 'importProject')
      return this.upload(
        action === 'importGroup' ? 'groups' : 'projects',
        form,
      );
    return this.run(async () => {
      const fields = buildFields(action, resource, form);
      const result = await manageResource(
        connection,
        resource,
        action,
        fields,
        confirmation,
        this.unmountSignal,
      );
      if (action !== 'openGroup') invalidate(connection);
      if (this.unmountSignal.aborted) return;
      const options = { mergeQuery: false, query: accountQuery(connection.id) };
      const { routes } = this.globals;
      if (action === 'delete') {
        close();
        void routes.home.open(undefined, options);
      } else if (result && action !== 'edit') {
        close();
        if (result.kind === 'projects')
          void routes.repository.open(
            { projectId: String(result.id) },
            options,
          );
        else void routes.group.open({ groupPath: result.fullPath }, options);
      } else if (
        result?.kind === 'groups' &&
        result.fullPath !== resource?.fullPath
      ) {
        close();
        void routes.group.open({ groupPath: result.fullPath }, options);
      } else {
        runInAction(() => {
          this.success =
            action === 'transfer'
              ? t('management.queued')
              : t('common.updated');
        });
      }
    });
  }
}
