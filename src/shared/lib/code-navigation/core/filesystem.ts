export interface NavigationFileSystem {
  readFile(path: string): Promise<string | null>;
  fileExists(path: string): Promise<boolean>;
  listSourceFiles?(): Promise<string[]>;
  readDirectory(path: string): Promise<string[]>;
}
export type FileSystemFactory = (
  signal: AbortSignal,
  priority?: boolean,
) => NavigationFileSystem;
