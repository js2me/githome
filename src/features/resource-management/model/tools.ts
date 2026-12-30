import {
  actionBound,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { projectImportStatus } from '@/shared/api/gitlab/endpoints/administration/import';
import {
  getPullMirror,
  type PullMirror,
  savePullMirror,
  syncPullMirror,
} from '@/shared/api/gitlab/endpoints/administration/pull';
import {
  addMirror,
  changeMirror,
  downloadExport,
  exportStatus,
  listMirrors,
  type Mirror,
  type MirrorAction,
  mirrorHost,
  startExport,
  type ToolScope,
  verifyMirror,
} from '@/shared/api/gitlab/endpoints/administration/tools';
import { verifyResource } from '@/shared/api/gitlab/endpoints/administration/verification';
import { t } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { trackDraft } from './draft';
import type { PolicySummary } from './features/access';

export interface ResourcePrompt {
  title: string;
  message: string | PolicySummary;
  label: string;
  danger?: boolean;
  run: () => void;
}

type Change = MirrorAction | (() => FormData);
export type ResourceTask = 'read' | 'write';

export class ResourceTools {
  @observableRef accessor mirrors: Mirror[] = [];
  @observableRef accessor editing: Mirror | undefined;
  @observableRef accessor pull: PullMirror | null | undefined;
  @observable accessor message = '';
  @observableRef accessor publicKey: { id: number; text: string } | undefined;
  @observable accessor ready = false;
  @observable accessor edited = false;
  @observable accessor exporting = false;
  @observable accessor groupExportRequested = false;
  private draft?: () => boolean;
  constructor(
    private scope: ToolScope,
    private run: (
      kind: ResourceTask,
      task: () => Promise<void>,
    ) => Promise<void>,
    private ask: (prompt: ResourcePrompt) => void,
  ) {}
  // Pull fields are mounted after the initial REST request. Snapshot those
  // inputs only, independently of the other settings and the mirror list.
  @actionBound attachDraft(scope?: Element) {
    this.draft = scope && trackDraft(scope);
    this.edited = false;
  }
  readonly track = (element: HTMLFieldSetElement) => {
    queueMicrotask(() => {
      if (element.isConnected) this.attachDraft(element);
    });
  };
  readonly hasDraft = () => !!this.draft?.();
  @actionBound edit() {
    this.edited = this.hasDraft();
    this.message = '';
  }
  private notify(value: string) {
    runInAction(() => {
      this.message = value;
    });
  }
  @actionBound checkImport() {
    this.message = '';
    return this.run('read', async () => {
      this.notify(
        await projectImportStatus(
          this.scope.connection,
          this.scope.resource.id,
          this.scope.signal,
        ),
      );
    });
  }
  private async loadPull() {
    runInAction(() => {
      this.pull = undefined;
      this.ready = false;
      this.attachDraft();
    });
    const data = await getPullMirror(this.scope);
    this.scope.signal.throwIfAborted();
    runInAction(() => {
      this.pull = data;
      this.ready = true;
    });
  }
  private discardDraft(run: () => void) {
    if (this.hasDraft())
      return this.ask({
        title: t('management.discardTitle'),
        message: t('management.discardHint'),
        label: t('management.discard'),
        danger: true,
        run,
      });
    run();
  }
  @actionBound refreshPull() {
    this.discardDraft(this.reloadPull);
  }
  @actionBound private reloadPull() {
    this.message = '';
    return this.safe('read', () => this.loadPull());
  }
  private confirmPull(label: string, run: () => void, host = this.pull?.host) {
    this.ask({
      title: t('management.pull'),
      message: t('management.confirmPull', {
        path:
          host && host !== '—'
            ? `${host} → ${this.scope.resource.fullPath}`
            : this.scope.resource.fullPath,
      }),
      label,
      danger: true,
      run,
    });
  }
  private applyPull(save: () => Promise<void>) {
    if (!this.ready || this.pull === undefined) return;
    this.notify('');
    void this.safe('write', async () => {
      await verifyResource(this.scope);
      const current = await getPullMirror(this.scope);
      if (current?.revision !== this.pull?.revision)
        throw new LocalizedError('management.mirrorChanged');
      this.scope.signal.throwIfAborted();
      await save();
      this.notify(t('management.saved'));
      await this.loadPull();
    });
  }
  @actionBound updatePull(read: () => FormData) {
    if (!this.ready || !this.hasDraft()) return;
    const address = String(read().get('url') ?? '').trim();
    this.confirmPull(
      t('common.save'),
      () => {
        const form = read();
        this.applyPull(() => savePullMirror(this.scope, form, this.pull));
      },
      address ? mirrorHost(address) : this.pull?.host,
    );
  }
  @actionBound syncPull(force: boolean) {
    if (!this.ready || !this.pull?.enabled || this.hasDraft()) return;
    this.confirmPull(
      t(force ? 'management.forcePull' : 'management.sync'),
      () => this.applyPull(() => syncPullMirror(this.scope, force)),
    );
  }
  private async checkExport() {
    const status = await exportStatus(this.scope);
    this.scope.signal.throwIfAborted();
    runInAction(() => {
      this.exporting =
        !!status &&
        ['queued', 'started', 'regeneration_in_progress'].includes(status);
    });
    return status;
  }
  @actionBound check() {
    this.message = '';
    return this.run('read', async () => {
      const status = await this.checkExport();
      this.notify(
        status
          ? t('management.status', { status })
          : t('management.groupExport'),
      );
    });
  }
  @actionBound start() {
    if (this.exporting) return;
    // GitLab offers no status endpoint for group exports. A second request
    // before a successful download must be intentional.
    if (this.groupExportRequested)
      return this.ask({
        title: t('management.export'),
        message: t('management.confirmExportAgain', {
          path: this.scope.resource.fullPath,
        }),
        label: t('management.exportAgain'),
        run: this.requestExport,
      });
    return this.requestExport();
  }
  @actionBound private requestExport() {
    this.message = '';
    return this.run('write', async () => {
      await verifyResource(this.scope);
      const status = await this.checkExport();
      if (this.exporting) {
        this.notify(t('management.status', { status }));
        return;
      }
      await startExport(this.scope);
      runInAction(() => {
        this.exporting = this.scope.resource.kind === 'projects';
        this.groupExportRequested = this.scope.resource.kind === 'groups';
      });
      this.notify(t('management.accepted'));
    });
  }
  @actionBound download() {
    this.message = '';
    return this.run('read', async () => {
      await verifyResource(this.scope);
      const blob = await downloadExport(this.scope);
      this.scope.signal.throwIfAborted();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${this.scope.resource.path}-export.tar.gz`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      runInAction(() => {
        this.groupExportRequested = false;
      });
      this.notify(t('management.downloadStarted'));
    });
  }
  private async reload() {
    runInAction(() => {
      this.ready = false;
      this.publicKey = undefined;
    });
    const mirrors = await listMirrors(this.scope);
    this.scope.signal.throwIfAborted();
    runInAction(() => {
      this.mirrors = mirrors;
      this.ready = true;
    });
  }
  private safe(kind: ResourceTask, task: () => Promise<void>) {
    return this.run(kind, async () => {
      try {
        this.scope.signal.throwIfAborted();
        await task();
      } catch (error) {
        if (
          error instanceof LocalizedError &&
          ['management.mirrorChanged', 'management.changed'].includes(error.key)
        ) {
          runInAction(() => {
            this.ready = false;
          });
          throw error;
        }
        if (
          error instanceof LocalizedError &&
          [
            'management.invalidMirror',
            'management.invalidHostKeys',
            'management.mirrorCredentials',
            'management.pullUrl',
            'management.regex',
          ].includes(error.key)
        )
          throw error;
        if (error instanceof GitLabApiError)
          throw new LocalizedError('gitlab.apiError', { status: error.status });
        throw new LocalizedError('management.mirrorError');
      }
    });
  }
  @actionBound refresh() {
    this.message = '';
    return this.safe('read', () => this.reload());
  }
  @actionBound openEditor(mirror?: Mirror) {
    if (mirror && (!this.ready || !this.mirrors.includes(mirror))) return;
    this.discardDraft(() => {
      runInAction(() => {
        this.attachDraft();
        this.editing = mirror;
        this.publicKey = undefined;
        this.message = '';
      });
      if (!mirror) void this.refresh();
    });
  }
  @actionBound create(form: FormData, saved: () => void) {
    if (!this.ready) return;
    this.message = '';
    return this.safe('write', async () => {
      await verifyResource(this.scope);
      await addMirror(this.scope, form);
      this.scope.signal.throwIfAborted();
      saved();
      this.notify(t('management.disabledMirror'));
      await this.reload();
    });
  }
  @actionBound change(mirror: Mirror, action: Change) {
    if (!this.ready || !this.mirrors.includes(mirror)) return;
    if (action === 'publicKey') return this.applyMirror(mirror, action);
    if (
      typeof action === 'function' &&
      (!this.hasDraft() || this.editing !== mirror)
    )
      return;
    const label =
      typeof action === 'function'
        ? t('common.save')
        : action === 'enabled'
          ? t(mirror.enabled ? 'autoClose.disable' : 'autoClose.enable')
          : t(`management.${action}`);
    this.ask({
      title: t('management.mirrors'),
      message: t('management.confirmMirror', {
        action: label,
        id: mirror.id,
        host: mirror.host,
      }),
      label,
      danger: action === 'delete',
      run: () => this.applyMirror(mirror, action),
    });
  }
  @actionBound private applyMirror(mirror: Mirror, action: Change) {
    if (!this.ready || !this.mirrors.includes(mirror)) return;
    const change = typeof action === 'function' ? action() : action;
    this.message = '';
    this.publicKey = undefined;
    return this.safe(action === 'publicKey' ? 'read' : 'write', async () => {
      if (action !== 'publicKey') {
        await verifyResource(this.scope);
        await verifyMirror(this.scope, mirror);
        this.scope.signal.throwIfAborted();
      }
      const key = await changeMirror(this.scope, mirror, change);
      if (action === 'publicKey') {
        if (!key) throw new LocalizedError('management.mirrorError');
        runInAction(() => {
          this.publicKey = { id: mirror.id, text: key };
        });
        return;
      }
      if (this.editing) {
        runInAction(() => {
          this.attachDraft();
          this.editing = undefined;
        });
      }
      this.notify(t('management.saved'));
      await this.reload();
    });
  }
}
