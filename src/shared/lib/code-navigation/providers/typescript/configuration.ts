import ts from 'typescript-legacy';
export type Reader = (path: string) => Promise<string | null>;

// Let TypeScript interpret JSONC, inherited paths and relative base URLs.
// Replay the synchronous parser when it discovers another local config.
export async function compilerOptions(read: Reader) {
  const configs = new Map<string, string | null>();
  const root = await read('tsconfig.json');
  const source = root ?? (await read('jsconfig.json'));
  let options: ts.CompilerOptions = {};
  if (source !== null) {
    const file = root === null ? '/jsconfig.json' : '/tsconfig.json';
    const config = ts.parseConfigFileTextToJson(file, source).config;
    if (config)
      for (let i = 0; i < 12; i++) {
        const missing = new Set<string>();
        const lookup = (path: string) => {
          if (!path.startsWith('/') || path.includes('/node_modules/'))
            return undefined;
          if (!configs.has(path)) missing.add(path);
          return configs.get(path) ?? undefined;
        };
        const parsed = ts.parseJsonConfigFileContent(
          config,
          {
            useCaseSensitiveFileNames: true,
            readDirectory: () => [],
            fileExists: (path) => lookup(path) !== undefined,
            readFile: lookup,
          },
          '/',
          {},
          file,
        );
        options = parsed.options;
        if (!missing.size) break;
        for (const path of missing)
          configs.set(path, await read(path.slice(1)));
      }
  }
  return {
    target: ts.ScriptTarget.Latest,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    ...options,
    allowJs: true,
    noLib: true,
    types: [],
    noResolve: false,
    plugins: [],
    noEmit: true,
  };
}
