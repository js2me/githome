export type DiffFileContentLoader = (
  filePath: string,
  ref: string,
  priority?: boolean,
) => Promise<string>;
