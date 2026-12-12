import type { LocalRemote } from './types';

export function parseLocalRemote(
  name: string,
  input: string,
): LocalRemote | undefined {
  const scp = /^(?:[^@/\s]+@)?(\[[^\]]+\]|[^:/\\\s]+):([^/].*)$/.exec(input);
  const url = URL.parse(scp ? `ssh://${scp[1]}/${scp[2]}` : input);
  if (!url) return;
  const path = url.pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '');
  if (!path.includes('/') || !url.hostname || url.search || url.hash) return;
  if (url.protocol === 'ssh:')
    return {
      name,
      transport: 'ssh',
      host: url.hostname,
      port: url.port || '22',
      path,
    };
  if (url.protocol === 'https:' || url.protocol === 'http:')
    return {
      name,
      transport: 'web',
      host: url.hostname,
      origin: url.origin,
      path,
    };
}
