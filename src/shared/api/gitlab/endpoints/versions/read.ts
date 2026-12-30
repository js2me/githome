import { fetchGitlabJson, GitLabApiError } from '../../client';
import { getCurrentUserId } from '../get-current-user';
import { projectAccess } from '../members/access-requests';
import { getProject } from '../projects/get-project';
import { mayPublish } from './access';
import {
  capture,
  changed,
  paths,
  type RepositoryRelease,
  type RepositoryTag,
  type Scope,
  type Snapshot,
  sha,
  validId,
} from './contracts';
import { sameLink, validLink } from './links';

function validTag(tag: RepositoryTag, name: string) {
  return (
    tag?.name === name &&
    sha(tag.target) &&
    sha(tag.commit?.id) &&
    typeof tag.protected === 'boolean' &&
    (tag.message === null || typeof tag.message === 'string') &&
    (!tag.commit.authored_date ||
      Number.isFinite(Date.parse(tag.commit.authored_date)))
  );
}

export function validRelease(release: RepositoryRelease, tag: RepositoryTag) {
  const links = release?.assets?.links;
  return (
    release?.tag_name === tag.name &&
    release.commit?.id === tag.commit.id &&
    (typeof release.name === 'string' || release.name === null) &&
    (typeof release.description === 'string' || release.description === null) &&
    typeof release.released_at === 'string' &&
    Number.isFinite(Date.parse(release.released_at)) &&
    (release.milestones == null ||
      (Array.isArray(release.milestones) &&
        release.milestones.every(
          (item) => validId(item?.id) && typeof item.title === 'string',
        ))) &&
    Array.isArray(links) &&
    links.every(validLink) &&
    new Set(links.map((item) => item.id)).size === links.length
  );
}

export function sameTag(a: RepositoryTag, b: RepositoryTag) {
  return (
    a.name === b.name &&
    a.target === b.target &&
    a.commit.id === b.commit.id &&
    a.commit.authored_date === b.commit.authored_date &&
    a.protected === b.protected &&
    a.message === b.message &&
    a.created_at === b.created_at &&
    a.release?.tag_name === b.release?.tag_name &&
    a.release?.description === b.release?.description
  );
}

export function sameRelease(a: RepositoryRelease, b: RepositoryRelease) {
  if (
    a.tag_name !== b.tag_name ||
    a.name !== b.name ||
    a.description !== b.description ||
    a.created_at !== b.created_at ||
    a.released_at !== b.released_at ||
    a.author?.id !== b.author?.id ||
    a.commit?.id !== b.commit?.id
  )
    return false;
  const milestones = new Map(
    b.milestones?.map((item) => [item.id, item.title]),
  );
  if (
    milestones.size !== (a.milestones?.length ?? 0) ||
    a.milestones?.some((item) => milestones.get(item.id) !== item.title)
  )
    return false;
  const links = new Map(b.assets?.links.map((item) => [item.id, item]));
  return (
    links.size === a.assets?.links.length &&
    a.assets.links.every((item) => {
      const other = links.get(item.id);
      return !!other && sameLink(item, other);
    })
  );
}

async function releaseFor(scope: Scope, signal: AbortSignal) {
  try {
    const release = await fetchGitlabJson<RepositoryRelease>(
      scope.connection,
      paths(scope).release,
      { signal, cache: 'no-store' },
    );
    if (!release) throw changed();
    return release;
  } catch (error) {
    if (error instanceof GitLabApiError && error.status === 404) return null;
    throw error;
  }
}

export async function inspectVersion(
  scope: Scope,
  signal: AbortSignal,
  expected?: Snapshot,
): Promise<Snapshot> {
  const { copy, verify } = capture(scope);
  const endpoints = paths(copy);
  const { connection, projectId, projectPath } = copy;
  signal.throwIfAborted();
  const [project, actor] = await Promise.all([
    getProject(connection, projectId, signal, 'no-store'),
    getCurrentUserId(connection, signal),
  ]);
  if (
    !validId(actor) ||
    project?.id !== projectId ||
    project.path_with_namespace !== projectPath
  )
    throw changed();
  const level = projectAccess(project);
  if (
    expected &&
    (expected.actor !== actor ||
      expected.level !== level ||
      expected.projectId !== projectId ||
      expected.projectPath !== projectPath ||
      expected.tag.name !== copy.name)
  )
    throw changed();

  // On write, finish even the potentially paginated protected-tag checks
  // before reading the exact tag and release one last time.
  const granted =
    expected &&
    (await mayPublish(copy, project, actor, expected.tag.protected, signal));
  signal.throwIfAborted();
  const [tag, release] = await Promise.all([
    fetchGitlabJson<RepositoryTag>(connection, endpoints.tag, {
      signal,
      cache: 'no-store',
    }),
    releaseFor(copy, signal),
  ]);
  // Tags::DestroyService deletes a matching release as a side effect.
  // A 404 alone can also mean insufficient visibility. Require the tag
  // response to say explicitly that no release is associated.
  if (
    !validTag(tag, copy.name) ||
    (release === null
      ? tag.release !== null
      : !validRelease(release, tag) ||
        tag.release?.tag_name !== tag.name ||
        (tag.release.description ?? '') !== (release.description ?? ''))
  )
    throw changed();
  if (
    expected &&
    (!sameTag(expected.tag, tag) ||
      (release
        ? !expected.release || !sameRelease(expected.release, release)
        : !!expected.release))
  )
    throw changed();

  const allowed =
    granted ?? (await mayPublish(copy, project, actor, tag.protected, signal));
  signal.throwIfAborted();
  verify();
  return { projectId, projectPath, tag, release, level, actor, allowed };
}
