// Only the data-only schema of the pinned js-yaml release is used.
declare module 'js-yaml' {
  const JSON_SCHEMA: object;
  function load(
    source: string,
    options: { schema: object; maxDepth: number },
  ): unknown;
}
