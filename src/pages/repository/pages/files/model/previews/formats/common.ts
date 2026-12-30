export type ObjectValue = Record<string, unknown>;

export function object(value: unknown): ObjectValue | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as ObjectValue)
    : undefined;
}
export function string(value: unknown) {
  return typeof value === 'string' ? value : '';
}

export class PreviewTooLarge extends Error {}

export function invalid(): never {
  throw new Error('invalid');
}
export function bounded(count: number, max: number) {
  if (count > max) throw new PreviewTooLarge();
}

// Reject cycles and shared collections before rendering. An alias-heavy YAML
// document can otherwise expand into a much larger output than the source.
export function checkTree(data: unknown) {
  const visited = new Set<object>();
  const stack: Array<[unknown, number]> = [[data, 0]];
  let total = 0;
  let characters = 0;
  while (stack.length) {
    const [value, depth] = stack.pop()!;
    bounded(++total, 100000);
    bounded(depth, 64);
    if (typeof value === 'string') {
      characters += value.length;
      bounded(characters, 4 * 1024 * 1024);
    }
    if (!value || typeof value !== 'object') continue;
    if (visited.has(value)) invalid();
    visited.add(value);
    for (const child of Object.values(value)) stack.push([child, depth + 1]);
  }
}
