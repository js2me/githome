import type { RepositoryEntry } from '@/shared/lib/repository-files/contracts';

export const sortRepositoryTreeItems = (
  items: RepositoryEntry[],
): RepositoryEntry[] =>
  [...items].sort((left, right) => {
    if (left.type !== right.type) {
      return left.type === 'tree' ? -1 : 1;
    }

    return left.name.localeCompare(right.name);
  });

export const isMarkdownPath = (path: string) =>
  /\.(md|markdown|mdown|mkd|mkdn|rmd)$/i.test(path);
