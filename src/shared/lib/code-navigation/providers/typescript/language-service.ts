import ts from 'typescript-legacy';
import type { Definition, DefinitionRequest } from '../../core/types';
import { compilerOptions, type Reader } from './configuration';
import { dependencies } from './dependencies';

function location(source: ts.SourceFile, offset: number) {
  const { line, character } = source.getLineAndCharacterOfPosition(offset);
  return { line: line + 1, column: character };
}

function collectDefinitions(
  service: ts.LanguageService,
  program: ts.Program,
  root: string,
  position: number,
) {
  const found = service.getDefinitionAtPosition(root, position) ?? [];
  const definitions: Definition[] = [];
  for (const info of found) {
    const file = program.getSourceFile(info.fileName);
    if (!file || info.kind === ts.ScriptElementKind.alias) continue;
    const { start, length } = info.textSpan;
    definitions.push({
      name: info.name,
      kind: info.kind,
      path: info.fileName.slice(1),
      range: {
        start: location(file, start),
        end: location(file, start + length),
      },
    });
  }
  return definitions;
}

async function resolveModule(
  name: string,
  parent: string,
  options: ts.CompilerOptions,
  read: Reader,
) {
  // TypeScript probes paths in priority order. Never fetch package dependencies.
  const known = new Map<string, boolean>();
  for (let i = 0; i < 24; i++) {
    let next: string | undefined;
    const result = ts.resolveModuleName(name, parent, options, {
      getCurrentDirectory: () => '/',
      readFile: () => undefined,
      fileExists: (path) => {
        if (
          !path.startsWith('/') ||
          path.includes('/node_modules/') ||
          path.endsWith('.json')
        )
          return false;
        if (!known.has(path)) next ??= path;
        return known.get(path) ?? false;
      },
    }).resolvedModule;
    if (result || !next) return result;
    known.set(next, (await read(next.slice(1))) !== null);
  }
}

function loadedSources(files: Map<string, string | null>) {
  const sources: [string, string][] = [];
  for (const [path, text] of files)
    if (text !== null) sources.push([path, text]);
  return sources;
}

export async function analyze(
  request: DefinitionRequest,
  load: Reader,
  resolveLoaded?: (files: [string, string][]) => Promise<Definition[]>,
): Promise<Definition[]> {
  const files = new Map<string, string | null>();
  let bytes = 0;
  const read: Reader = async (path) => {
    if (files.has(path)) return files.get(path)!;
    if (files.size >= 96 || bytes > 8 * 1024 * 1024) return null;
    const content = await load(path);
    bytes += (content?.length ?? 0) * 2;
    files.set(path, content);
    return content;
  };
  const root = `/${request.path}`;
  if ((await read(request.path)) === null) return [];
  const options = await compilerOptions(read);
  const resolved = new Map<string, ts.ResolvedModule | undefined>();
  const key = (file: string, name: string) => `${file}\0${name}`;
  const host: ts.LanguageServiceHost = {
    getCompilationSettings: () => options,
    getCurrentDirectory: () => '/',
    getDefaultLibFileName: () => '/lib.d.ts',
    getScriptFileNames: () => [root],
    getScriptVersion: () => '1',
    getScriptSnapshot: (path) => {
      const text = files.get(path.slice(1));
      return text == null ? undefined : ts.ScriptSnapshot.fromString(text);
    },
    fileExists: (path) => files.get(path.slice(1)) != null,
    readFile: (path) => files.get(path.slice(1)) ?? undefined,
    resolveModuleNames: (names, parent) =>
      names.map((name) => resolved.get(key(parent, name))),
  };
  // Rebuild only the small, loaded dependency graph after resolving new edges.
  for (let depth = 0; depth < 24; depth++) {
    const service = ts.createLanguageService(host);
    try {
      const program = service.getProgram()!;
      const source = program.getSourceFile(root);
      if (
        !source ||
        request.line < 1 ||
        request.line > source.getLineStarts().length
      )
        return [];
      const position = source.getPositionOfLineAndCharacter(
        request.line - 1,
        request.column,
      );
      const definitions = collectDefinitions(service, program, root, position);
      if (definitions.length)
        return resolveLoaded
          ? resolveLoaded(loadedSources(files))
          : definitions;
      const pending = new Map<string, [string, string]>();
      const add = (file: string, name: string) => {
        const id = key(file, name);
        if (!resolved.has(id)) pending.set(id, [file, name]);
      };
      for (const file of program.getSourceFiles()) {
        for (const name of dependencies(
          file,
          program.getTypeChecker(),
          file === source ? position : undefined,
        ))
          add(file.fileName, name);
      }
      if (!pending.size || files.size >= 96) break;
      for (const [id, [file, name]] of [...pending].slice(0, 3)) {
        const module = await resolveModule(name, file, options, read);
        resolved.set(id, module);
        if (module) break;
      }
    } finally {
      service.dispose();
    }
  }
  return resolveLoaded ? resolveLoaded(loadedSources(files)) : [];
}
