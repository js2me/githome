import { LruCache } from '../cache/source-cache';
import type { FileSystemFactory, NavigationFileSystem } from './filesystem';
import type { ProviderRegistry } from './registry';
import type { Definition, DefinitionRequest } from './types';

// An engine belongs to a single immutable repository revision.
export class NavigationEngine {
  private sources = new LruCache<string | null>(32);
  private results = new LruCache<Definition[]>(128);
  private lifetime = new AbortController();
  constructor(
    private registry: ProviderRegistry,
    private createFS: FileSystemFactory,
  ) {}
  supports(path: string) {
    return !!this.registry.forPath(path);
  }
  private filesystem(signal: AbortSignal): NavigationFileSystem {
    const fs = this.createFS(signal);
    const pending = new Map<string, Promise<string | null>>();
    const readFile = async (path: string) => {
      signal.throwIfAborted();
      const cached = this.sources.get(path);
      if (cached !== undefined) return cached;
      let task = pending.get(path);
      if (!task) {
        task = fs
          .readFile(path)
          .then((text) => {
            signal.throwIfAborted();
            if (text === null || text.length <= 512 * 1024)
              this.sources.set(path, text);
            return text;
          })
          .finally(() => pending.delete(path));
        pending.set(path, task);
      }
      return task;
    };
    return {
      readFile,
      fileExists: async (path) => (await readFile(path)) !== null,
      readDirectory: (path) => fs.readDirectory(path),
    };
  }
  readFile(path: string, signal: AbortSignal) {
    return this.filesystem(
      AbortSignal.any([signal, this.lifetime.signal]),
    ).readFile(path);
  }
  async resolveDefinition(request: DefinitionRequest, cancel: AbortSignal) {
    const signal = AbortSignal.any([cancel, this.lifetime.signal]);
    signal.throwIfAborted();
    const provider = this.registry.forPath(request.path);
    if (!provider) return [];
    const key = JSON.stringify(request);
    const cached = this.results.get(key);
    if (cached) return cached;
    const result = await provider.resolveDefinition(request, {
      signal,
      fs: this.filesystem(signal),
    });
    signal.throwIfAborted();
    this.results.set(key, result);
    return result;
  }
  dispose() {
    this.lifetime.abort();
    this.registry.dispose();
    this.sources.clear();
    this.results.clear();
  }
}
