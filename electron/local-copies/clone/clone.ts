import { lstat, mkdir, realpath, rmdir } from 'node:fs/promises';
import path from 'node:path';
import type { LocalCloneRequest } from '../../../src/shared/lib/local-copies/clone';
import { GitError, runGit } from '../../ai/workspace/git';
import { LocalCopyError } from '../git';
import { canonicalDirectory } from './directory';

const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0;
const validPart = (segment: string) =>
  /^[\w.-]+$/.test(segment) && !/^\.{1,2}$|^\.git$|\.$/i.test(segment);

const folderName = (value: string) =>
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value) ? `_${value}` : value;

export function resolveClone(request: LocalCloneRequest) {
  const base = request && typeof request.gitlabUrl === 'string' ? URL.parse(request.gitlabUrl) : null;
  if (!base || base.protocol !== 'https:' || base.username || base.password || base.hash || base.search)
    throw new LocalCopyError('cloneHttps');
  const project = typeof request.projectPath === 'string' ? request.projectPath.split('/') : [];
  if (!request.connectionId || typeof request.connectionId !== 'string'
    || !positiveInteger(request.projectId) || project.length < 2 || !project.every(validPart)
    || typeof request.token !== 'string' || !request.token || request.token.length > 16384)
    throw new LocalCopyError('cloneFailed');
  const mr = request.mergeRequest;
  if (mr && (!positiveInteger(mr.iid) || typeof mr.branch !== 'string' || !mr.branch
    || mr.branch.length > 1024 || /[\u0000-\u0020\u007f]/.test(mr.branch)))
    throw new LocalCopyError('cloneFailed');

  const host = base.hostname.replace(/[^a-z\d.-]/gi, '_') + (base.port ? `_${base.port}` : '');
  const name = project[project.length - 1];
  const destination = [host, ...project.slice(0, -1), mr ? `${name}-mr-${request.projectId}-${mr.iid}` : name];
  const url = `${base.origin}${base.pathname.replace(/\/+$/, '')}/${project.join('/')}.git`;
  return { url, destination: destination.map(folderName), branch: mr?.branch };
}

async function ensureChild(parent: string, component: string) {
  const directory = path.join(parent, component);
  try {
    await mkdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  if (!(await lstat(directory)).isDirectory() || await realpath(directory) !== directory)
    throw new LocalCopyError('folderUnavailable');
  return directory;
}

export async function cloneRepository(root: string, request: LocalCloneRequest) {
  const { url, destination, branch } = resolveClone(request);
  let parent = await canonicalDirectory(root);
  if (parent !== root) throw new LocalCopyError('folderUnavailable');
  let target: string;
  try {
    for (const component of destination.slice(0, -1)) parent = await ensureChild(parent, component);
    target = path.join(parent, destination[destination.length - 1]);
    await mkdir(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST')
      throw new LocalCopyError('cloneExists');
    throw new LocalCopyError('folderUnavailable');
  }

  try {
    await runGit([
      '-c', 'core.fsmonitor=false', '-c', 'submodule.recurse=false',
      'clone', '--template=', '--no-recurse-submodules',
      ...(branch ? [`--branch=${branch}`] : []),
      '--', url, target,
    ], {
      credentials: { username: 'oauth2', token: request.token },
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });
    return target;
  } catch (error) {
    // Git normally removes its partial checkout. Only remove our empty reservation.
    await rmdir(target).catch(() => undefined);
    throw new LocalCopyError(error instanceof GitError && error.kind === 'missing' ? 'gitMissing' : 'cloneFailed');
  }
}
