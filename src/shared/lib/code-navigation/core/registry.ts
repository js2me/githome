import type { CodeNavigationProvider } from './provider';
export class ProviderRegistry {
  private readonly providers = new Map<string, CodeNavigationProvider>();
  private readonly registered = new Set<CodeNavigationProvider>();
  register(provider: CodeNavigationProvider) {
    this.registered.add(provider);
    for (const extension of provider.extensions)
      this.providers.set(extension.toLowerCase(), provider);
  }
  forPath(path: string) {
    return this.providers.get(path.slice(path.lastIndexOf('.')).toLowerCase());
  }
  mayHaveReferenceLens(line: string) {
    for (const provider of this.registered) {
      if (provider.mayHaveReferenceLens?.(line)) return true;
    }
    return false;
  }
  dispose() {
    for (const provider of this.registered) provider.dispose();
    this.registered.clear();
    this.providers.clear();
  }
}
