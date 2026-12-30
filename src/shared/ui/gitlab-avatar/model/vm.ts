import { Capacitor } from '@capacitor/core';
import { onlineManager, QueryObserver } from '@tanstack/query-core';
import { actionBound, computedStruct, observable, reaction } from '@xmob/core';
import { queryClient } from 'mobx-tanstack-query/preset';
import {
  fetchGitlabAssetBlob,
  isGitlabProxiedAssetUrl,
  normalizeGitlabBaseUrl,
  resolveGitlabAssetUrl,
} from '@/shared/api/gitlab';
import {
  type AvatarSubject,
  readAvatar,
} from '@/shared/api/gitlab/endpoints/projects/avatar/read';
import { gitlabConnectionKey } from '@/shared/api/gitlab/queries/core/keys';
import { avatarKey } from '@/shared/api/gitlab/queries/projects/avatar';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';
import { VM } from '@/shared/lib/view-models/vm';

export interface GitlabAvatarPayload {
  avatarUrl: string | null | undefined;
  name: string;
  className?: string;
  connection?: GitLabConnection | null;
  resource?: AvatarSubject;
}

const resolveAvatar = (
  raw: string | null | undefined,
  connection: GitLabConnection | null,
) => {
  if (!raw?.trim()) return null;
  try {
    const base =
      connection && new URL(`${normalizeGitlabBaseUrl(connection.gitlabUrl)}/`);
    const url = new URL(raw, base ?? globalThis.location?.href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      if (url.protocol === 'blob:' || /^data:image\//i.test(url.href)) {
        return { direct: url.href, account: null, preferAuthenticated: false };
      }
      return null;
    }
    if (url.username || url.password) return null;
    let hadToken = false;
    // GitLab account credentials belong in authenticated request headers, never in img.src.
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:private_token|access_token|oauth_token)$/i.test(key)) {
        url.searchParams.delete(key);
        hadToken = true;
      }
    }
    const direct = url.href;
    const account = url.origin === base?.origin ? connection : null;
    const resolved = account && resolveGitlabAssetUrl(account, direct);
    const useProxy = Boolean(resolved && isGitlabProxiedAssetUrl(resolved));
    return {
      direct,
      account,
      preferAuthenticated: Boolean(
        account &&
          (hadToken || useProxy || Capacitor.getPlatform() === 'android'),
      ),
    };
  } catch {
    return null;
  }
};

export class GitlabAvatarVM extends VM<GitlabAvatarPayload> {
  @observable accessor displaySrc: string | null = null;

  private objectUrl: string | null = null;
  private stopAvatar?: () => void;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private retried = false;
  private triedDirect = false;

  @computedStruct
  private get source() {
    const connection =
      this.payload.connection === undefined
        ? this.globals.stores.settings.activeConnection
        : this.payload.connection;
    const { resource, avatarUrl } = this.payload;
    if (resource && avatarUrl && !/^(?:blob:|data:image\/)/i.test(avatarUrl))
      return connection && Number.isSafeInteger(resource.id) && resource.id > 0
        ? {
            direct: avatarUrl,
            account: connection,
            preferAuthenticated: true,
            resource,
          }
        : null;
    return resolveAvatar(avatarUrl, connection);
  }

  private showDirect() {
    this.triedDirect = true;
    this.displaySrc =
      this.source && !('resource' in this.source) ? this.source.direct : null;
  }

  @actionBound
  handleImageError() {
    if (this.source?.account && !this.stopAvatar) {
      this.displaySrc = null;
      this.loadAuthenticated(this.source.account, this.source.direct);
    } else if (!this.triedDirect) {
      this.showDirect();
    } else {
      this.displaySrc = null;
      if (!this.retried && onlineManager.isOnline() && this.source) {
        this.retried = true;
        this.retryTimer = setTimeout(this.retryFailed, 5000);
      }
    }
  }

  @actionBound
  private retryFailed() {
    if (this.displaySrc || !onlineManager.isOnline()) return;
    this.loadSource();
  }

  private loadAuthenticated(connection: GitLabConnection, avatarUrl: string) {
    const resource =
      this.source && 'resource' in this.source
        ? this.source.resource
        : undefined;
    const observer = new QueryObserver(queryClient, {
      queryKey: resource
        ? avatarKey(connection, resource, avatarUrl)
        : ['gitlab-avatar', ...gitlabConnectionKey(connection), avatarUrl],
      staleTime: 60 * 60_000,
      retry: false,
      queryFn: async ({ signal }) => {
        if (resource)
          return readAvatar(connection, resource, signal, avatarUrl);
        const blob = await fetchGitlabAssetBlob(connection, avatarUrl, signal);
        // A sign-in page can be returned with HTTP 200 instead of an image.
        if (!blob.size || /^text\/html|^application\/json/i.test(blob.type))
          throw new Error('Invalid avatar response');
        return blob;
      },
    });
    let current: Blob | undefined;
    const update = () => {
      const { data, isError, isFetching } = observer.getCurrentResult();
      if (data && data !== current) {
        current = data;
        this.showBlob(data);
      } else if (!data && isError && !isFetching && !this.displaySrc) {
        this.handleImageError();
      }
    };
    this.stopAvatar = observer.subscribe(update);
    update();
  }

  @actionBound
  private showBlob(blob: Blob) {
    this.releaseObjectUrl();
    this.objectUrl = URL.createObjectURL(blob);
    this.displaySrc = this.objectUrl;
  }

  private releaseObjectUrl() {
    const url = this.objectUrl;
    this.objectUrl = null;
    // An <img> created and removed in the same update can still have a
    // pending image request until the browser processes the DOM changes.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  private releaseSource() {
    clearTimeout(this.retryTimer);
    this.stopAvatar?.();
    this.stopAvatar = undefined;
    this.triedDirect = false;
    this.releaseObjectUrl();
  }

  private loadSource() {
    this.releaseSource();
    this.displaySrc = null;
    const source = this.source;
    if (!source) return;
    if (source.preferAuthenticated && source.account) {
      this.loadAuthenticated(source.account, source.direct);
    } else {
      this.showDirect();
    }
  }

  willMount() {
    reaction(
      () => this.source,
      () => {
        this.retried = false;
        this.loadSource();
      },
      { fireImmediately: true, signal: this.unmountSignal },
    );
    const unsubscribe = onlineManager.subscribe((online) => {
      if (online && !this.stopAvatar) this.retryFailed();
    });
    this.unmountSignal.addEventListener('abort', unsubscribe, { once: true });
  }

  didUnmount() {
    this.releaseSource();
  }
}
