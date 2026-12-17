import type { NavigationFileSystem } from './filesystem';
import type { Definition, DefinitionRequest } from './types';
export interface NavigationContext {
  fs: NavigationFileSystem;
  signal: AbortSignal;
}
export interface CodeNavigationProvider {
  readonly id: string;
  readonly extensions: readonly string[];
  resolveDefinition(
    request: DefinitionRequest,
    context: NavigationContext,
  ): Promise<Definition[]>;
  dispose(): void;
}
