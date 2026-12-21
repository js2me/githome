import type { NavigationFileSystem } from './filesystem';
import type {
  Definition,
  DefinitionRequest,
  ReferenceLens,
  ReferenceResult,
} from './types';
export interface NavigationContext {
  fs: NavigationFileSystem;
  signal: AbortSignal;
  // Indexing can outlive an individual lookup, up to the lifetime of the revision.
  sharedFS?: NavigationFileSystem;
  preferredPaths?: readonly string[];
}
export interface CodeNavigationProvider {
  readonly id: string;
  readonly extensions: readonly string[];
  resolveDefinition(
    request: DefinitionRequest,
    context: NavigationContext,
  ): Promise<Definition[]>;
  findReferences?(
    request: DefinitionRequest,
    context: NavigationContext,
    onPartial?: (result: ReferenceResult) => void,
  ): Promise<ReferenceResult>;
  mayHaveReferenceLens?(line: string): boolean;
  listReferenceLenses?(
    path: string,
    context: NavigationContext,
    onPartial?: (lenses: ReferenceLens[]) => void,
  ): Promise<ReferenceLens[]>;
  dispose(): void;
}
