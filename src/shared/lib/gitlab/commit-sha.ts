export const isFullCommitSha = (ref: string) =>
  /^(?:[\da-f]{40}|[\da-f]{64})$/i.test(ref);
