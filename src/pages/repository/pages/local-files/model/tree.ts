export interface LocalFileNode {
  name: string;
  path: string;
  children?: LocalFileNode[];
}

export function buildLocalTree(paths: string[]) {
  const roots: LocalFileNode[] = [];
  const directories = new Map<string, LocalFileNode[]>();
  directories.set('', roots);
  for (const path of paths) {
    const parts = path.split('/');
    let parent = '';
    for (const [index, name] of parts.entries()) {
      const current = parent ? `${parent}/${name}` : name;
      const siblings = directories.get(parent);
      if (index === parts.length - 1) {
        siblings?.push({ name, path });
      } else if (!directories.has(current)) {
        const children: LocalFileNode[] = [];
        directories.set(current, children);
        siblings?.push({ name, path: current, children });
      }
      parent = current;
    }
  }
  for (const entries of directories.values())
    entries.sort(
      (a, b) =>
        Number(!!b.children) - Number(!!a.children) ||
        a.name.localeCompare(b.name),
    );
  return roots;
}
