// Match the entire ref. Only '*' is special, and it can also match '/'.
export function matchesRefPattern(name: string, pattern: string) {
  const parts = pattern.split('*');
  if (parts.length === 1) return name === pattern;
  const first = parts.shift() ?? '';
  const last = parts.pop() ?? '';
  if (!name.startsWith(first) || !name.endsWith(last)) return false;
  let cursor = first.length;
  for (const part of parts) {
    const next = name.indexOf(part, cursor);
    if (next < 0) return false;
    cursor = next + part.length;
  }
  return cursor <= name.length - last.length;
}
