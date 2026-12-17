export interface NavigationFileSystem {
  readFile(path: string): Promise<string | null>;
  fileExists(path: string): Promise<boolean>;
  readDirectory(path: string): Promise<string[]>;
}
export type FileSystemFactory = (signal: AbortSignal) => NavigationFileSystem;
