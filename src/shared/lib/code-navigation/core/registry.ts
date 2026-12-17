import type { CodeNavigationProvider } from './provider';
export class ProviderRegistry {
  private readonly providers = new Map<string, CodeNavigationProvider>();
  register(provider: CodeNavigationProvider) {
    for (const extension of provider.extensions)
      this.providers.set(extension.toLowerCase(), provider);
  }
  forPath(path: string) {
    return this.providers.get(path.slice(path.lastIndexOf('.')).toLowerCase());
  }
  dispose() {
    for (const provider of new Set(this.providers.values())) provider.dispose();
    this.providers.clear();
  }
}
