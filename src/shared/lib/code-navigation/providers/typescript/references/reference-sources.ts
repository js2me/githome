import { typescriptExtensions } from '../extensions';

interface ReferenceSources {
  list(): Promise<string[] | undefined>;
  read(paths: string[]): Promise<(string | null)[]>;
}

const maximumFiles = 1200;
const maximumBytes = 24 * 1024 * 1024;

function eligiblePath(path: string) {
  const parts = path.split('/');
  return (
    !parts.includes('node_modules') &&
    (parts.at(-1) === 'package.json' ||
      typescriptExtensions.includes(
        path.slice(path.lastIndexOf('.')).toLowerCase(),
      ))
  );
}

export function quickReferencePaths(path: string, changes: readonly string[]) {
  const directory = path.slice(0, path.lastIndexOf('/') + 1);
  const nearby = changes.filter((file) => file.startsWith(directory));
  return [...new Set([path, ...nearby, ...changes].filter(eligiblePath))].slice(
    0,
    24,
  );
}

export async function loadReferenceSources(
  sources: ReferenceSources,
  firstPath: string,
  preferredPaths: readonly string[] = [],
) {
  const listed = await sources.list();
  const eligible = new Set(
    [
      ...quickReferencePaths(firstPath, preferredPaths),
      ...(listed ?? []),
    ].filter(eligiblePath),
  );
  eligible.delete(firstPath);
  const paths = [firstPath, ...eligible];
  const files: [string, string][] = [];
  let bytes = 0;
  let complete = !!listed && paths.length <= maximumFiles;
  for (
    let offset = 0;
    offset < Math.min(paths.length, maximumFiles);
    offset += 8
  ) {
    const batch = paths.slice(offset, Math.min(offset + 8, maximumFiles));
    const texts = await sources.read(batch);
    for (const [index, text] of texts.entries()) {
      if (text === null || bytes + text.length * 2 > maximumBytes) {
        complete = false;
        continue;
      }
      files.push([batch[index], text]);
      bytes += text.length * 2;
    }
    if (bytes >= maximumBytes && offset + batch.length < paths.length) {
      complete = false;
      break;
    }
  }
  return { files, complete };
}
