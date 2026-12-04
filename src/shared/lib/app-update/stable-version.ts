export const stableTag = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function compareStableVersions(first: string, second: string) {
  const left = stableTag.exec(first);
  const right = stableTag.exec(second);
  if (!left || !right) return undefined;

  for (let i = 1; i <= 3; i++) {
    if (left[i].length !== right[i].length) {
      return left[i].length > right[i].length ? 1 : -1;
    }
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }

  return 0;
}
