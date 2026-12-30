import {
  actionBound,
  computed,
  observable,
  observableRef,
  runInAction,
} from '@xmob/core';
import { blockHistoryWhile } from 'mobx-location-history';
import { WorkspaceVM } from '@/features/workspace-navigation/model/workspace';
import { GitLabApiError } from '@/shared/api/gitlab/client';
import { canRemoveTag } from '@/shared/api/gitlab/endpoints/versions/access';
import {
  type AssetType,
  changed,
  type Operation,
  type ReleaseAsset,
  type Scope,
  type Snapshot,
} from '@/shared/api/gitlab/endpoints/versions/contracts';
import {
  directDownload,
  safeLink,
} from '@/shared/api/gitlab/endpoints/versions/links';
import { inspectVersion } from '@/shared/api/gitlab/endpoints/versions/read';
import { saveVersion } from '@/shared/api/gitlab/endpoints/versions/save';
import type { MessageKey } from '@/shared/lib/i18n';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { isOnline } from '@/shared/lib/query/connectivity';

export type VersionAction = Operation['kind'];
export interface Context {
  scope: Scope;
  expectedSha?: string;
  fromRelease: boolean;
}
interface Props {
  context: Context;
  onClose: () => void;
  onRefresh: (action?: VersionAction) => void;
}
const labels: Record<VersionAction | 'summary', MessageKey> = {
  summary: 'versionActions.manage',
  create: 'versions.newRelease',
  edit: 'versionActions.edit',
  removeTag: 'versionActions.removeTag',
  removeRelease: 'versionActions.removeRelease',
  addAsset: 'versionActions.addAsset',
  editAsset: 'versionActions.editAsset',
  removeAsset: 'versionActions.removeAsset',
};
const utcInput = (value?: string) =>
  value ? new Date(value).toISOString().slice(0, 19) : '';

function message(error: unknown): MessageKey {
  if (
    error instanceof LocalizedError &&
    error.key.startsWith('versionActions.')
  )
    return error.key;
  if (error instanceof GitLabApiError && [401, 403].includes(error.status))
    return 'versionActions.denied';
  if (error instanceof GitLabApiError && error.status === 404)
    return 'versionActions.changed';
  return 'versionActions.readFailed';
}

export class VersionDialogVM extends WorkspaceVM<Props> {
  readonly scope = this.payload.context.scope;
  @observableRef accessor state: Snapshot | undefined;
  @observableRef accessor asset: ReleaseAsset | undefined;
  @observable accessor pane: VersionAction | 'summary' = 'summary';
  @observable accessor pending = false;
  @observable accessor error: MessageKey | undefined;
  @observable accessor confirmation = '';
  @observable accessor name = '';
  @observable accessor date = '';
  @observable accessor notes = '';
  @observable accessor url = '';
  @observable accessor linkType: AssetType = 'other';
  @observable accessor path = '';

  protected override willMount() {
    blockHistoryWhile(() => this.pending, {
      history: this.globals.history,
      signal: this.unmountSignal,
      blocker: () => {},
    });
    void this.load();
  }
  get title() {
    return labels[this.pane];
  }
  get release() {
    return this.state?.release;
  }
  get links() {
    return this.release?.assets?.links ?? [];
  }
  get mayRemoveTag() {
    return !!this.state && canRemoveTag(this.state);
  }
  get online() {
    return isOnline();
  }
  get blocked() {
    return [
      'versionActions.changed',
      'versionActions.uncertain',
      'versionActions.denied',
    ].includes(this.error ?? '');
  }
  get removing() {
    return (
      this.pane === 'removeTag' ||
      this.pane === 'removeRelease' ||
      this.pane === 'removeAsset'
    );
  }
  get expectedName() {
    return this.pane === 'removeAsset' ? this.asset?.name : this.scope.name;
  }
  @computed get canSubmit() {
    if (
      !this.online ||
      this.pending ||
      this.blocked ||
      !this.state?.allowed ||
      this.pane === 'summary'
    )
      return false;
    if (this.removing) return this.confirmation === this.expectedName;
    if (!this.name.trim()) return false;
    if (this.pane === 'addAsset' || this.pane === 'editAsset')
      return !!this.url.trim();
    return this.pane === 'create' || !!this.date;
  }
  linkHref(url: string) {
    return safeLink(url, this.scope.connection.gitToken);
  }
  download(asset: ReleaseAsset) {
    return directDownload(this.scope, asset);
  }
  @actionBound async load() {
    if (this.pending) return;
    this.error = undefined;
    this.state = undefined;
    const signal = this.unmountSignal;
    const { expectedSha, fromRelease } = this.payload.context;
    try {
      const state = await inspectVersion(this.scope, signal);
      if (
        (expectedSha && state.tag.commit.id !== expectedSha) ||
        (fromRelease && !state.release)
      )
        throw changed();
      if (!signal.aborted)
        runInAction(() => {
          this.state = state;
        });
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = message(error);
        });
    }
  }

  @actionBound open(action: VersionAction, asset?: ReleaseAsset) {
    if (
      this.pending ||
      this.blocked ||
      !this.state?.allowed ||
      this.pane !== 'summary'
    )
      return;
    if (asset && !this.links.includes(asset)) return;
    this.error = undefined;
    this.confirmation = '';
    this.pane = action;
    this.asset = asset;
    this.name =
      action === 'create'
        ? this.scope.name
        : action === 'edit'
          ? this.release?.name || this.scope.name
          : (asset?.name ?? '');
    this.notes = this.release?.description ?? '';
    this.date = utcInput(this.release?.released_at);
    this.url = asset && this.linkHref(asset.url) ? asset.url : '';
    this.linkType = asset?.link_type ?? 'other';
    this.path = '';
  }
  @actionBound setValue(
    key: 'name' | 'date' | 'notes' | 'url' | 'path' | 'confirmation',
    value: string,
  ) {
    if (!this.pending && !this.blocked) this[key] = value;
  }
  @actionBound setType(value: AssetType) {
    if (!this.pending && !this.blocked) this.linkType = value;
  }
  @actionBound close() {
    if (this.pending) return;
    if (this.blocked) this.payload.onRefresh();
    else if (this.pane === 'summary') this.payload.onClose();
    else {
      this.pane = 'summary';
      this.error = undefined;
    }
  }
  private operation(): Operation {
    const kind = this.pane;
    const confirmation = this.confirmation;
    if (kind === 'removeTag' || kind === 'removeRelease')
      return { kind, confirmation };
    if (kind === 'removeAsset' && this.asset)
      return { kind, id: this.asset.id, confirmation };
    const name = this.name.trim();
    if (kind === 'create' || kind === 'edit') {
      const released_at =
        this.date && this.date !== utcInput(this.release?.released_at)
          ? new Date(`${this.date}Z`).toISOString()
          : undefined;
      return { kind, fields: { name, description: this.notes, released_at } };
    }
    const fields = {
      name,
      url: this.url.trim(),
      link_type: this.linkType,
      direct_asset_path: this.path.trim() || undefined,
    };
    if (kind === 'addAsset') return { kind, fields };
    if (kind === 'editAsset' && this.asset)
      return { kind, id: this.asset.id, fields };
    throw changed();
  }

  @actionBound async submit() {
    if (!this.canSubmit || !this.state) return;
    this.pending = true;
    this.error = undefined;
    const signal = this.unmountSignal;
    try {
      const operation = this.operation();
      await saveVersion(this.scope, this.state, operation, signal);
      if (!signal.aborted) {
        // The parent may navigate to the newly created release. Unlock
        // history after GitLab confirms the write, before changing tabs.
        runInAction(() => {
          this.pending = false;
        });
        this.payload.onRefresh(operation.kind);
      }
    } catch (error) {
      if (!signal.aborted)
        runInAction(() => {
          this.error = message(error);
        });
    } finally {
      if (!signal.aborted)
        runInAction(() => {
          this.pending = false;
        });
    }
  }
}
