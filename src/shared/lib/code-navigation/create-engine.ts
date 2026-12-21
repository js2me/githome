import { NavigationEngine } from './core/engine';
import type { FileSystemFactory } from './core/filesystem';
import { ProviderRegistry } from './core/registry';
import { TypeScriptProvider } from './providers/typescript/provider';

export function createNavigationEngine(
  files: FileSystemFactory,
  preferredPaths?: readonly string[],
) {
  const registry = new ProviderRegistry();
  registry.register(new TypeScriptProvider());
  return new NavigationEngine(registry, files, preferredPaths);
}
