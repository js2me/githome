import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import { getResource } from '../projects/management';
import type { ToolScope } from './tools';

export async function verifyResource({
  connection,
  resource,
  signal,
}: ToolScope) {
  const current = await getResource(
    connection,
    resource.kind,
    resource.id,
    signal,
  );
  signal.throwIfAborted();
  if (
    current.id !== resource.id ||
    current.fullPath !== resource.fullPath ||
    current.pending ||
    !!current.archived !== !!resource.archived
  )
    throw new LocalizedError('management.changed');
}

// Distinguish repositories on the same server without retaining the private
// URL, username, password or query string in the view model.
export async function mirrorRevision(address: string, settings: unknown[]) {
  const url = URL.parse(address);
  const target = url && [url.protocol, url.host, url.pathname];
  const bytes = new TextEncoder().encode(JSON.stringify([target, settings]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

export async function gzipArchive(blob: Blob) {
  const header = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
  return header[0] === 0x1f && header[1] === 0x8b && header[2] === 8;
}
