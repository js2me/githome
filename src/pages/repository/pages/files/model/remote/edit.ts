import { structuredPatch } from 'diff';
import { restoreEndings } from '@/shared/lib/diff/restore-endings';
import { LocalizedError } from '@/shared/lib/i18n/localized-error';
import type { FileEdit, Snapshot } from './repository';
import { snapshotPointer } from './safety/lfs';

export type EditMode =
  | 'create'
  | 'upload'
  | 'edit'
  | 'replace'
  | 'move'
  | 'delete'
  | 'chmod'
  | 'directory';

export function decodeContent(content: string) {
  try {
    const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
    if (bytes.includes(0)) return null;
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      bytes,
    );
  } catch {
    return null;
  }
}

export async function encodeUpload(file: Blob) {
  return encodeBytes(new Uint8Array(await file.arrayBuffer()));
}

export function encodeBytes(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

export function fileAction(
  mode: EditMode,
  previousPath: string,
  path: string,
  content: string,
  snapshot?: Snapshot,
): FileEdit {
  if (
    !path ||
    path
      .split('/')
      .some(
        (part) =>
          !part ||
          part === '.' ||
          part === '..' ||
          part.toLowerCase() === '.git',
      )
  )
    throw new LocalizedError('files.invalidPath');
  if (mode === 'directory')
    return { action: 'create', file_path: `${path}/.gitkeep`, content: '' };
  if (mode === 'create' || mode === 'upload')
    return {
      action: 'create',
      file_path: path,
      content,
      ...(mode === 'upload' && { encoding: 'base64' as const }),
    };
  if (!snapshot?.last_commit_id)
    throw new LocalizedError('files.couldNotLoadTheFileContents');
  if (mode !== 'delete' && mode !== 'chmod' && snapshotPointer(snapshot))
    throw new LocalizedError('files.lfsLocal');
  const revision = {
    file_path: previousPath,
    last_commit_id: snapshot.last_commit_id,
  };
  switch (mode) {
    case 'move':
      return {
        action: 'move',
        previous_path: previousPath,
        file_path: path,
        last_commit_id: snapshot.last_commit_id,
      };
    case 'delete':
      return { action: 'delete', ...revision };
    case 'chmod':
      return {
        action: 'chmod',
        ...revision,
        execute_filemode: !snapshot.execute_filemode,
      };
    case 'replace':
      return { action: 'update', ...revision, content, encoding: 'base64' };
    case 'edit': {
      const initial = decodeContent(snapshot.content);
      if (initial === null) throw new LocalizedError('files.binary');
      return {
        action: 'update',
        ...revision,
        content: restoreEndings(initial, content),
      };
    }
  }
}

export function changedLines(previous: string, next: string) {
  if (previous.length + next.length > 2_000_000) return undefined;
  const result = structuredPatch('', '', previous, next, undefined, undefined, {
    context: 3,
    timeout: 180,
  });
  if (
    !result ||
    result.hunks.reduce((sum, hunk) => sum + hunk.lines.length, 0) > 10_000
  )
    return undefined;
  return result.hunks.flatMap((hunk) => [
    `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
    ...hunk.lines,
  ]);
}
