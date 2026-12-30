import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import {
  buildGitlabRequestHeaders,
  resolveGitlabRequestUrl,
} from '../../client';
import { canRemoveTag } from './access';
import {
  capture,
  changed,
  denied,
  type Operation,
  paths,
  type ReleaseAsset,
  type RepositoryRelease,
  type Scope,
  type Snapshot,
  uncertain,
} from './contracts';
import { checkAsset, directDownload, sameLink, validLink } from './links';
import { inspectVersion, validRelease } from './read';

interface Write {
  method: 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: object;
  ifUnmodifiedSince?: string;
}

type AssetOperation = Extract<
  Operation,
  { kind: 'addAsset' | 'editAsset' | 'removeAsset' }
>;
function assetRequest(
  scope: Scope,
  state: Snapshot,
  operation: AssetOperation,
): Write {
  const { links } = paths(scope);
  const items = state.release?.assets?.links;
  if (!items) throw changed();
  const id = 'id' in operation ? operation.id : undefined;
  const original = items.find((item) => item.id === id);
  if (operation.kind !== 'addAsset' && !original) throw changed();
  if (operation.kind === 'removeAsset') {
    if (operation.confirmation !== original?.name) throw changed();
    return { method: 'DELETE', path: `${links}/${id}` };
  }
  const { name, url, link_type, direct_asset_path } = operation.fields;
  checkAsset(operation.fields, items, scope.connection.gitToken, id);
  if (
    original &&
    original.name === name &&
    original.url === url &&
    original.link_type === link_type &&
    !direct_asset_path
  )
    throw new LocalizedError('versionActions.unchanged');
  return {
    method: id ? 'PUT' : 'POST',
    path: id ? `${links}/${id}` : links,
    body: {
      name,
      url,
      link_type,
      direct_asset_path: direct_asset_path || undefined,
    },
  };
}

function request(scope: Scope, state: Snapshot, operation: Operation): Write {
  const { release, tag } = state;
  const { release: releasePath, releases, tag: tagPath } = paths(scope);
  if (!state.allowed) throw denied();
  switch (operation.kind) {
    case 'removeTag': {
      if (operation.confirmation !== tag.name || !canRemoveTag(state))
        throw changed();
      return {
        method: 'DELETE',
        path: tagPath,
        ifUnmodifiedSince: tag.commit.authored_date
          ? new Date(tag.commit.authored_date).toUTCString()
          : undefined,
      };
    }
    case 'removeRelease':
      if (operation.confirmation !== tag.name || !release) throw changed();
      return { method: 'DELETE', path: releasePath };
    case 'create':
    case 'edit': {
      const { name, description, released_at } = operation.fields;
      if (
        !name.trim() ||
        (released_at !== undefined && !Number.isFinite(Date.parse(released_at)))
      )
        throw changed();
      if (operation.kind === 'create') {
        if (release) throw changed();
        // No ref: if the existing tag disappeared, never recreate it from
        // the current default branch as a side effect of publishing.
        return {
          method: 'POST',
          path: releases,
          body: { tag_name: tag.name, name, description, released_at },
        };
      }
      if (!release) throw changed();
      const body = {
        ...(name !== release.name && { name }),
        ...(description !== (release.description ?? '') && { description }),
        ...(released_at &&
          released_at !== release.released_at && { released_at }),
      };
      if (!Object.keys(body).length)
        throw new LocalizedError('versionActions.unchanged');
      return { method: 'PUT', path: releasePath, body };
    }
    default: {
      return assetRequest(scope, state, operation);
    }
  }
}

function verifyLink(
  scope: Scope,
  state: Snapshot,
  operation: Exclude<AssetOperation, { kind: 'removeAsset' }>,
  data: unknown,
) {
  const link = data as ReleaseAsset;
  const { name, url, link_type, direct_asset_path } = operation.fields;
  if (
    !validLink(link) ||
    link.name !== name ||
    link.url !== url ||
    link.link_type !== link_type ||
    (operation.kind === 'editAsset'
      ? link.id !== operation.id
      : state.release?.assets?.links.some((item) => item.id === link.id)) ||
    (direct_asset_path &&
      directDownload(scope, link)?.path !== direct_asset_path)
  )
    throw uncertain();
}
async function verifyResponse(
  scope: Scope,
  response: Response,
  state: Snapshot,
  operation: Operation,
) {
  if ([404, 409, 412].includes(response.status)) throw changed();
  if ([401, 403].includes(response.status)) throw denied();
  if ([400, 405, 413, 415, 422, 429].includes(response.status))
    throw new LocalizedError('versionActions.rejected');
  if (operation.kind === 'removeTag') {
    if (response.status !== 204) throw uncertain();
    return;
  }
  const create = operation.kind === 'create' || operation.kind === 'addAsset';
  if (response.status !== 200 && !(create && response.status === 201))
    throw uncertain();
  const data = await response.json();
  switch (operation.kind) {
    case 'removeRelease':
      if (
        data?.tag_name !== state.tag.name ||
        data.name !== state.release?.name ||
        data.description !== state.release?.description ||
        (data.commit && data.commit.id !== state.tag.commit.id)
      )
        throw uncertain();
      return;
    case 'create':
    case 'edit': {
      const release = data as RepositoryRelease;
      const { name, description, released_at } = operation.fields;
      if (
        !validRelease(release, state.tag) ||
        release.name !== name ||
        (release.description ?? '') !== description ||
        (released_at &&
          Date.parse(release.released_at) !== Date.parse(released_at))
      )
        throw uncertain();
      return;
    }
    case 'removeAsset': {
      const original = state.release?.assets?.links.find(
        (item) => item.id === operation.id,
      );
      if (!original || !sameLink(original, data)) throw uncertain();
      return;
    }
    default: {
      verifyLink(scope, state, operation, data);
    }
  }
}

export async function saveVersion(
  scope: Scope,
  state: Snapshot,
  operation: Operation,
  signal: AbortSignal,
) {
  const { copy, verify } = capture(scope);
  const pending = JSON.stringify([state, operation]);
  request(copy, state, operation);
  const current = await inspectVersion(copy, signal, state);
  verify();
  if (pending !== JSON.stringify([state, operation])) throw changed();
  const { method, path, body, ifUnmodifiedSince } = request(
    copy,
    current,
    operation,
  );
  const { connection } = copy;
  signal.throwIfAborted();
  try {
    const response = await fetch(
      resolveGitlabRequestUrl(connection.gitlabUrl, `/api/v4${path}`),
      {
        method,
        signal,
        cache: 'no-store',
        redirect: 'error',
        headers: buildGitlabRequestHeaders(connection.gitlabUrl, {
          'PRIVATE-TOKEN': connection.gitToken,
          ...(body && { 'Content-Type': 'application/json' }),
          ...(ifUnmodifiedSince && {
            'If-Unmodified-Since': ifUnmodifiedSince,
          }),
        }),
        body: body && JSON.stringify(body),
      },
    );
    await verifyResponse(copy, response, current, operation);
  } catch (error) {
    if (error instanceof LocalizedError) throw error;
    throw uncertain();
  }
}
