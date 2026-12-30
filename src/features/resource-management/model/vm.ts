import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import {
  importArchive,
  projectImportStatus,
} from '@/shared/api/gitlab/endpoints/administration/import';
import {
  type Destination,
  requiresParent,
} from '@/shared/api/gitlab/endpoints/projects/destinations/api';
import {
  getResource,
  manageResource,
  type Resource,
  type ResourceKind,
} from '@/shared/api/gitlab/endpoints/projects/management';
import {
  getManagementAccess,
  type ManagementAccess,
} from '@/shared/api/gitlab/endpoints/projects/management-access';
import { refreshProjectDirectory } from '@/shared/api/gitlab/queries/projects/cache';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { t } from '@/shared/lib/i18n';
import { accountQuery } from '@/shared/lib/navigation/account-location';
import { buildFields } from './fields';
import {
  actionFor,
  type Creation,
  choices,
  type Panel,
  sectionFor,
  sections,
} from './sections';
import { type ResourcePrompt, type ResourceTask, ResourceTools } from './tools';

export type Subject = { kind: ResourceKind; id: number };

export class ResourceVM extends WorkspaceVM<{
  connection: GitLabConnection;
  subject?: Subject;
  initialAction?: Creation;
  close: () => void;
}> {
  @observableRef accessor resource: Resource | undefined;
  @observableRef accessor access: ManagementAccess = {};
  @observable accessor error = '';
  @observable private accessor running: ResourceTask | undefined;
  @computed get busy() {
    return this.running !== undefined;
  }
  @computed get writing() {
    return this.running === 'write';
  }
  @observable accessor success = '';
  @observable accessor confirmation = '';
  // undefined uses the server default. null is an incomplete selection.
  @observableRef accessor destination: Destination | 'top' | null | undefined;
  @observable accessor purgeAcknowledged = false;
  @observableRef accessor tools: ResourceTools | undefined;
  // Scoped to this dialog. Changing the account or subject mounts a new VM.
  private exportTools?: ResourceTools;
  @observableRef accessor prompt: ResourcePrompt | undefined;
  @observable accessor importedProject: number | undefined;
  @observable accessor panel: Panel = 'edit';
  @computed get action() {
    return actionFor(this.panel);
  }
  @computed get section() {
    return sectionFor(this.panel);
  }
  @computed get sections() {
    return this.resource &&
      !this.payload.initialAction &&
      (!this.resource.pending || this.choices.includes('purge'))
      ? sections(this.resource, this.access)
      : [];
  }
  @computed get choices() {
    return choices(this.resource, this.access);
  }
  @actionBound ask(prompt?: ResourcePrompt) {
    this.prompt = prompt;
  }
  @actionBound select(panel: Panel) {
    const action = actionFor(panel);
    this.tools = undefined;
    if (
      this.resource &&
      (action === 'export' || action === 'mirrors' || action === 'pull')
    ) {
      this.tools =
        (action === 'export' && this.exportTools) ||
        new ResourceTools(
          {
            connection: this.payload.connection,
            resource: this.resource,
            signal: this.unmountSignal,
          },
          (kind, task) => this.run(kind, task),
          this.ask,
        );
      if (action === 'export') this.exportTools = this.tools;
      if (action === 'mirrors') void this.tools.refresh();
      if (action === 'pull') void this.tools.refreshPull();
    }
    this.panel = panel;
    this.destination = undefined;
    if (action === 'transfer') this.destination = null;
    if (
      action === 'createGroup' ||
      action === 'createProject' ||
      action === 'importGroup' ||
      action === 'importProject'
    ) {
      if (this.resource?.kind === 'groups')
        this.destination = {
          id: this.resource.id,
          full_path: this.resource.fullPath,
          kind: 'group',
        };
      else if (
        action === 'createGroup' &&
        requiresParent(this.payload.connection)
      )
        this.destination = null;
    }
    this.confirmation = '';
    this.purgeAcknowledged = false;
    this.error = '';
  }
  @actionBound choose(destination: Destination | 'top' | null | undefined) {
    this.destination = destination;
    if (this.action === 'transfer') this.confirmation = '';
    this.error = '';
  }
  @actionBound confirm(value: string) {
    this.confirmation = value;
  }
  @actionBound acknowledgePurge(checked: boolean) {
    this.purgeAcknowledged = checked;
  }
  protected willMount() {
    if (this.payload.subject) void this.load();
    else this.select(this.payload.initialAction ?? 'createProject');
  }
  private async run(kind: ResourceTask, task: () => Promise<void>) {
    if (this.busy) return;
    runInAction(() => {
      this.running = kind;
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
          this.running = undefined;
        });
    }
  }
  @actionBound load() {
    const { connection, subject } = this.payload;
    if (!subject) return;
    return this.run('read', async () => {
      const data = await getResource(
        connection,
        subject.kind,
        subject.id,
        this.unmountSignal,
      );
      this.unmountSignal.throwIfAborted();
      if (data.id !== subject.id) throw new Error(t('management.changed'));
      const access = await getManagementAccess(
        connection,
        data,
        this.unmountSignal,
      );
      this.unmountSignal.throwIfAborted();
      const initial = this.payload.initialAction;
      const available = choices(data, access);
      if (initial && !available.includes(initial))
        throw new Error(
          t(
            access.parentDeletion
              ? 'management.parentDeletion'
              : 'management.unavailable',
          ),
        );
      runInAction(() => {
        this.resource = data;
        this.access = access;
        this.select(
          initial ??
            (data.pending && available.includes('restore')
              ? 'restore'
              : (this.sections[0] ?? 'actions')),
        );
      });
    });
  }
  @actionBound checkImport() {
    const id = this.importedProject;
    if (!id) return;
    return this.run('read', async () => {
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
    const { destination } = this;
    if (destination === null || destination === 'top') return;
    return this.run('write', async () => {
      const id = await importArchive(
        connection,
        kind,
        form,
        this.unmountSignal,
        destination,
      );
      refreshProjectDirectory(connection);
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
    const { resource, action, confirmation, destination } = this;
    if (
      !action ||
      destination === null ||
      this.success ||
      !this.choices.includes(action) ||
      action === 'export' ||
      action === 'mirrors' ||
      action === 'pull'
    )
      return;
    if (action === 'importGroup' || action === 'importProject')
      return this.upload(
        action === 'importGroup' ? 'groups' : 'projects',
        form,
      );
    return this.run('write', async () => {
      const fields = buildFields(action, resource, form);
      const result = await manageResource(
        connection,
        resource,
        action,
        fields,
        confirmation,
        this.unmountSignal,
        destination,
      );
      refreshProjectDirectory(connection);
      if (this.unmountSignal.aborted) return;
      const options = { mergeQuery: false, query: accountQuery(connection.id) };
      const { routes } = this.globals;
      if (action === 'delete' || action === 'purge') {
        close();
        const list =
          resource?.kind === 'groups'
            ? { explorer: 'groups', groupTab: 'inactiveGroups' }
            : { explorer: 'projects', projectTab: 'inactive' };
        void routes.home.open(undefined, {
          ...options,
          query: { ...options.query, ...list },
        });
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
              : t('management.saved');
        });
      }
    });
  }
}
