import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import type {
  AgentProxyCredential,
  AgentProxyGrant,
  AgentProxyMode,
  GitHomeAgentProxyApi,
} from '@/shared/lib/agent-proxy/types';
import type { SettingsStore } from '@/shared/lib/gitlab/connection/settings';

type Connections = Pick<
  SettingsStore,
  'activeForgeItem' | 'allConnections' | 'connectionOptions'
>;
type ClipboardTarget = 'url' | 'token';
type ClipboardStatus = ClipboardTarget | 'failed';

export class AgentProxySettings {
  @observable accessor mode: AgentProxyMode = 'read';
  @observable accessor busy = false;
  @observable accessor failed = false;
  @observable accessor clipboard: ClipboardStatus | null = null;
  @observableRef accessor grants: readonly AgentProxyGrant[] = [];
  @observableRef private accessor reveal:
    | { credential: AgentProxyCredential; revision?: string }
    | undefined;
  private generation = 0;
  private copyAttempt = 0;

  constructor(
    private readonly settings: Connections,
    private readonly desktop: GitHomeAgentProxyApi | undefined = globalThis
      .window?.githomeAgentProxy,
  ) {}

  get available() {
    return Boolean(this.desktop);
  }

  @computed get activeLabel() {
    const id = this.settings.activeForgeItem?.id;
    return this.settings.connectionOptions.find((item) => item.id === id)
      ?.label;
  }

  @computed get credential() {
    const reveal = this.reveal;
    if (!reveal) return undefined;
    const id = reveal.credential.grant.connectionId;
    if (
      this.settings.allConnections.some(
        (item) =>
          item.id === id && item.credentialsRevision === reveal.revision,
      )
    )
      return reveal.credential;
    return undefined;
  }

  labelFor(grant: AgentProxyGrant) {
    return (
      this.settings.connectionOptions.find(
        (item) => item.id === grant.connectionId,
      )?.label ?? grant.label
    );
  }

  @actionBound setMode(mode: AgentProxyMode) {
    this.mode = mode;
  }

  @actionBound dismissCredential() {
    this.generation++;
    this.copyAttempt++;
    this.reveal = undefined;
    this.clipboard = null;
  }

  @actionBound close() {
    this.dismissCredential();
    this.mode = 'read';
  }

  @actionBound async load() {
    const desktop = this.desktop;
    if (!desktop) return;
    await this.run(async () => {
      const grants = await desktop.list();
      runInAction(() => {
        this.grants = grants;
      });
    });
  }

  @actionBound async create() {
    const { desktop, mode } = this;
    const active = this.settings.activeForgeItem;
    if (!desktop || !active || this.busy || this.credential) return;
    // IPC needs a plain copy of the saved account's scalar fields.
    const connection = { ...active };
    const generation = this.generation;
    await this.run(async () => {
      const credential = await desktop.create(connection, mode);
      if (
        generation !== this.generation ||
        !this.settings.allConnections.some(
          ({ id, credentialsRevision }) =>
            id === connection.id &&
            credentialsRevision === connection.credentialsRevision,
        )
      ) {
        await desktop.revoke(credential.grant.id);
        return;
      }
      runInAction(() => {
        this.grants = [...this.grants, credential.grant];
        this.reveal = { credential, revision: connection.credentialsRevision };
        this.mode = 'read';
      });
    });
  }

  @actionBound async revoke(id: string) {
    const desktop = this.desktop;
    if (!desktop) return;
    await this.run(async () => {
      await desktop.revoke(id);
      runInAction(() => {
        this.grants = this.grants.filter((item) => item.id !== id);
        if (this.reveal?.credential.grant.id === id) this.dismissCredential();
      });
    });
  }

  @actionBound async copy(value: ClipboardTarget, text: string) {
    const attempt = ++this.copyAttempt;
    this.clipboard = null;
    let status: ClipboardStatus;
    try {
      await navigator.clipboard.writeText(text);
      status = value;
    } catch {
      status = 'failed';
    }
    runInAction(() => {
      if (attempt === this.copyAttempt) this.clipboard = status;
    });
  }

  private async run(operation: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.failed = false;
    try {
      await operation();
    } catch {
      runInAction(() => {
        this.failed = true;
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }
}
