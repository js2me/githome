import { lstat, opendir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { LocalCopyError } from '../../git';

// The renderer cannot supply a root or a list of paths. Only expand the
// directory that the user selected in the native dialog for this operation.
const limits = { depth: 3, directories: 1024, entries: 25000, repositories: 100 };
const ignored = new Set(['node_modules', 'vendor', '__pycache__']);

export async function findRoots(selected: string) {
  const root = await realpath(selected).catch(() => {
    throw new LocalCopyError('folderUnavailable');
  });
  const paths: string[] = [];
  const queue = [{ directory: root, depth: 0 }];
  let limited = false;
  let skipped = 0;
  let budget = limits.entries;

  // Breadth first so a large subtree cannot crowd out sibling repositories.
  for (const { directory, depth } of queue) {
    if (paths.length >= limits.repositories) {
      limited = true;
      break;
    }
    try {
      // Reject links at the time of use, including a moved ancestor.
      if ((await realpath(directory)) !== directory || !(await lstat(directory)).isDirectory()) {
        skipped++;
        continue;
      }
      const marker = await lstat(path.join(directory, '.git')).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
          return null;
        },
      );
      if (marker) {
        // Git worktrees can have a file here. Do not descend into a
        // working tree, a submodule, a linked .git or Git's private data.
        if (marker.isFile() || marker.isDirectory()) paths.push(directory);
        else skipped++;
        continue;
      }
      if (depth >= limits.depth || budget <= 0) continue;
      if (queue.length >= limits.directories) {
        limited = true;
        continue;
      }
      const children: string[] = [];
      const stream = await opendir(directory);
      for await (const child of stream) {
        if (--budget <= 0) {
          limited = true;
          break;
        }
        if (
          !child.isDirectory() ||
          child.isSymbolicLink() ||
          child.name.startsWith('.') ||
          ignored.has(child.name.toLowerCase())
        )
          continue;
        if (queue.length + children.length >= limits.directories) {
          limited = true;
          break;
        }
        children.push(path.join(directory, child.name));
      }
      for (const child of children.sort()) queue.push({ directory: child, depth: depth + 1 });
    } catch {
      if (!depth) throw new LocalCopyError('folderUnavailable');
      skipped++;
    }
  }
  return { root, paths, limited, skipped };
}
