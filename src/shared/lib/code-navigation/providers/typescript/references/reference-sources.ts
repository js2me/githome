import { typescriptExtensions } from '../extensions';

interface ReferenceSources {
  list(): Promise<string[] | undefined>;
  read(paths: string[]): Promise<(string | null)[]>;
}

const maximumFiles = 1200;
const maximumBytes = 24 * 1024 * 1024;

export async function loadReferenceSources(
  sources: ReferenceSources,
  firstPath: string,
) {
  const listed = await sources.list();
  const eligible = new Set(
    listed?.filter((path) => {
      return (
        !path.split('/').includes('node_modules') &&
        (path.split('/').at(-1) === 'package.json' ||
          typescriptExtensions.includes(
            path.slice(path.lastIndexOf('.')).toLowerCase(),
          ))
      );
    }),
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
