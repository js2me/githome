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
  ready,
  uncertain,
} from '@/shared/api/gitlab/endpoints/projects/forks/contracts';
import { readProject } from '@/shared/api/gitlab/endpoints/projects/forks/read';
import {
  type Fields,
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
import { AvatarEditor } from '../avatar/model/vm';
import { GroupRulesEditor } from '../group-rules/model/vm';
import {
  accessSummary,
  type PolicySummary,
  ProjectAccessDraft,
} from './features/access';
import { unconfirmedSettings } from './features/summary';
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
  @observableRef accessor featureDraft: ProjectAccessDraft | undefined;
  @observable accessor error = '';
  @observable private accessor running: ResourceTask | undefined;
  @computed get busy() {
    return this.running !== undefined;
  }
  @computed get writing() {
    return this.running === 'write';
  }
  @observable accessor unconfirmed = false;
  @observableRef accessor missing: PolicySummary['rows'] = [];
  @observable accessor success = '';
  @observable accessor confirmation = '';
  // undefined uses the server default. null is an incomplete selection.
  @observableRef accessor destination: Destination | 'top' | null | undefined;
  @observable accessor purgeAcknowledged = false;
  @observableRef accessor tools: ResourceTools | undefined;
  @observableRef accessor avatar: AvatarEditor | undefined;
  @observableRef accessor groupRules: GroupRulesEditor | undefined;
  // Scoped to this dialog. Changing the account or subject mounts a new VM.
  private exportTools?: ResourceTools;
  @observableRef accessor prompt: ResourcePrompt | undefined;
  @observableRef accessor createdFork:
    | Pick<Resource, 'id' | 'fullPath'>
    | undefined;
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
  @actionBound clearError() {
    this.error = '';
  }
  @actionBound select(panel: Panel) {
    const action = actionFor(panel);
    this.tools = undefined;
    this.avatar = undefined;
    this.groupRules = undefined;
    if (
      panel === 'groupProtection' &&
      this.resource &&
      this.sections.includes('groupProtection')
    ) {
      this.groupRules = new GroupRulesEditor(
        {
          connection: this.payload.connection,
          resource: this.resource,
          signal: this.unmountSignal,
        },
        (kind, task) => this.run(kind, task),
        this.ask,
        this.clearError,
      );
      void this.groupRules.refresh();
    }
    if (
      panel === 'avatar' &&
      this.resource &&
      this.sections.includes('avatar')
    ) {
      this.avatar = new AvatarEditor(
        {
          connection: this.payload.connection,
          resource: this.resource,
          signal: this.unmountSignal,
        },
        this.globals.stores.navTree,
        (kind, task) => this.run(kind, task),
        this.ask,
      );
      void this.avatar.refresh();
    }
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
        this.featureDraft =
          data.kind === 'projects' ? new ProjectAccessDraft(data) : undefined;
        this.select(
          initial ??
            (data.pending && available.includes('restore')
              ? 'restore'
              : (this.sections[0] ?? 'actions')),
        );
      });
    });
  }
  private forkProgress(
    project: Pick<Resource, 'id' | 'fullPath'>,
    status?: string,
  ) {
    if (ready(status)) {
      const { connection, close } = this.payload;
      refreshProjectDirectory(connection);
      close();
      void this.globals.routes.repository.open(
        { projectId: String(project.id) },
        { mergeQuery: false, query: accountQuery(connection.id) },
      );
      return;
    }
    runInAction(() => {
      this.createdFork = { id: project.id, fullPath: project.fullPath };
      this.importedProject = project.id;
      this.success = t(
        status === 'failed' ? 'forks.importFailed' : 'forks.importPending',
        { path: project.fullPath },
      );
    });
  }
  @actionBound checkImport() {
    const id = this.importedProject;
    if (!id) return;
    return this.run('read', async () => {
      if (this.createdFork) {
        const { data } = await readProject(
          { connection: this.payload.connection, ...this.createdFork },
          this.unmountSignal,
        );
        this.unmountSignal.throwIfAborted();
        if (data.forked_from_project?.id !== this.resource?.id)
          throw uncertain();
        this.forkProgress(this.createdFork, data.import_status);
        return;
      }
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
  private checkFeatureAccess() {
    const draft = this.featureDraft;
    if (!draft || (!draft.needsAdjustment.length && !draft.invalidPages))
      return;
    this.select('access');
    throw new Error(
      t(
        draft.invalidPages
          ? 'featureAccess.pagesHint'
          : 'featureAccess.incompatible',
      ),
    );
  }

  private confirmSettings(resource: Resource, fields: Fields, form: FormData) {
    const summary = accessSummary(resource, fields);
    if (!summary.rows.length) return false;
    const group = resource.kind === 'groups';
    this.ask({
      title: t(group ? 'groupPolicy.confirm' : 'featureAccess.confirm', {
        path: resource.fullPath,
      }),
      label: t(group ? 'common.save' : 'featureAccess.save'),
      message: summary,
      danger: summary.published,
      run: () => void this.submit(form, true),
    });
    return true;
  }

  @actionBound private finish(
    action: string,
    result: Resource | undefined | void,
    fields: Fields,
  ) {
    const skipped =
      action === 'edit' && result ? unconfirmedSettings(result, fields) : {};
    this.unconfirmed = Object.keys(skipped).length > 0;
    this.missing =
      this.resource && this.unconfirmed
        ? accessSummary(this.resource, skipped).rows
        : [];
    this.success = t(
      this.unconfirmed
        ? 'groupPolicy.verify'
        : action === 'transfer'
          ? 'management.queued'
          : 'management.saved',
    );
  }

  @actionBound submit(form: FormData, accessConfirmed = false) {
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
      if (action === 'edit') this.checkFeatureAccess();
      const fields = buildFields(action, resource, form);
      if (
        resource &&
        action === 'edit' &&
        !accessConfirmed &&
        this.confirmSettings(resource, fields, form)
      )
        return;
      const result = await manageResource(
        connection,
        resource,
        action,
        fields,
        confirmation,
        this.unmountSignal,
        destination,
        this.access,
      );
      refreshProjectDirectory(connection);
      if (this.unmountSignal.aborted) return;
      const options = { mergeQuery: false, query: accountQuery(connection.id) };
      const { routes } = this.globals;
      if (action === 'fork' && result) {
        this.forkProgress(result, result.import_status);
      } else if (action === 'delete' || action === 'purge') {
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
        this.finish(action, result, fields);
      }
    });
  }
}
