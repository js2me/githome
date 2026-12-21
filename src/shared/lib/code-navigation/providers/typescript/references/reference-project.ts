import * as ts from 'typescript/ast';
import {
  API,
  type Program,
  type RawCompilerOptions,
  type Snapshot,
  SymbolFlags,
} from 'typescript/async';
import { createFileSystem } from 'typescript/fs';
import { instantiateWasm, WasmTransport } from 'typescript/wasm';
import type {
  CodeReference,
  Definition,
  DefinitionRequest,
  ReferenceLens,
  ReferenceResult,
} from '../../../core/types';
import { compilerOptions, type Reader } from '../configuration';

const positionOf = (source: ts.SourceFile, offset: number) => {
  const { line, character } = source.getLineAndCharacterOfPosition(offset);
  return { line: line + 1, column: character };
};

const exportedKinds = new Map([
  [ts.SyntaxKind.ClassDeclaration, 'class'],
  [ts.SyntaxKind.FunctionDeclaration, 'function'],
  [ts.SyntaxKind.InterfaceDeclaration, 'interface'],
  [ts.SyntaxKind.TypeAliasDeclaration, 'type'],
  [ts.SyntaxKind.EnumDeclaration, 'enum'],
]);

export class ReferenceProject {
  private project?: Promise<Snapshot>;
  private readonly files: Map<string, string>;

  static async create(
    files: [string, string][],
    complete: boolean,
    read: Reader,
    wasm: WebAssembly.Module,
  ) {
    const options = await compilerOptions(read);
    const api = new API({
      transport: new WasmTransport({
        instance: await instantiateWasm(wasm),
        cwd: '/',
      }),
    });
    return new ReferenceProject(files, complete, api, nativeOptions(options));
  }

  private constructor(
    entries: [string, string][],
    private readonly complete: boolean,
    private readonly api: API,
    private readonly options: RawCompilerOptions,
  ) {
    this.files = new Map(entries.map(([path, text]) => [`/${path}`, text]));
  }

  private async program(): Promise<Program> {
    this.project ??= this.api.createSnapshot({
      fileSystem: createFileSystem([...this.files]),
      createPrograms: [
        {
          rootFiles: [...this.files.keys()].filter(
            (path) => !path.endsWith('/package.json'),
          ),
          compilerOptions: this.options,
        },
      ],
    });
    const snapshot = await this.project;
    const program = snapshot.operation.createdPrograms?.[0];
    if (!program) throw new Error('TypeScript reference program unavailable');
    return program;
  }

  async dispose() {
    await this.api.close();
  }

  async include(path: string, read: Reader) {
    const file = `/${path}`;
    if (this.files.has(file)) return;
    const text = await read(path);
    if (text === null || this.files.has(file)) return;
    this.files.set(file, text);
    const oldProject = this.project;
    this.project = undefined;
    if (oldProject) await (await oldProject).dispose();
  }

  async definitions(request: DefinitionRequest): Promise<Definition[]> {
    const program = await this.program();
    const source = await program.getSourceFile(`/${request.path}`);
    const lineStart = source?.getLineStarts()[request.line - 1];
    if (!source || lineStart === undefined) return [];
    const node = ts.getTokenAtPosition(source, lineStart + request.column);
    if (!ts.isIdentifier(node) && !ts.isPrivateIdentifier(node)) return [];
    const { checker } = program.getProject();
    const found = await checker.getSymbolAtLocation(node);
    if (!found) return [];
    const symbol =
      found.flags & SymbolFlags.Alias
        ? await checker.getAliasedSymbol(found)
        : found;
    const handles = symbol.valueDeclaration
      ? [symbol.valueDeclaration]
      : symbol.declarations;
    const result: Definition[] = [];
    for (const handle of handles) {
      const declaration = await handle.resolve();
      const name =
        declaration && 'name' in declaration ? declaration.name : undefined;
      if (
        !declaration ||
        !name ||
        typeof name !== 'object' ||
        !('getSourceFile' in name)
      )
        continue;
      const token = name as ts.Node;
      const file = token.getSourceFile();
      result.push({
        path: file.fileName.slice(1),
        name: token.getText(file),
        kind: ts.SyntaxKind[declaration.kind] ?? 'definition',
        range: {
          start: positionOf(file, token.getStart(file)),
          end: positionOf(file, token.end),
        },
      });
    }
    return result;
  }

  async find(request: DefinitionRequest): Promise<ReferenceResult> {
    const program = await this.program();
    const source = await program.getSourceFile(`/${request.path}`);
    const start = source?.getLineStarts()[request.line - 1];
    if (!source || start === undefined)
      return { references: [], complete: false };
    const offset = start + request.column;
    if (
      request.column < 0 ||
      offset >= (source.getLineStarts()[request.line] ?? source.end)
    )
      return { references: [], complete: false };
    const references = new Map<string, CodeReference>();
    const token = ts.getTokenAtPosition(source, offset);
    const symbols = await program
      .getProject()
      .languageService.getReferencedSymbolsForNode(token, offset);
    for (const symbol of symbols) {
      const definition = await symbol.definition.resolve();
      const declarationName =
        definition && 'name' in definition ? definition.name : undefined;
      const excludeName = !definition || !ts.isImportSpecifier(definition);
      for (const handle of symbol.references) {
        const node = await handle.resolve();
        if (!node || (excludeName && node === declarationName)) continue;
        const file = node.getSourceFile();
        const start = node.getStart(file);
        const position = positionOf(file, start);
        const starts = file.getLineStarts();
        const sourceLine = file.text.slice(
          starts[position.line - 1],
          starts[position.line],
        );
        const previewColumn =
          position.column - (sourceLine.length - sourceLine.trimStart().length);
        references.set(`${file.fileName}:${start}`, {
          path: file.fileName.slice(1),
          name: file.text.slice(start, node.end),
          kind: definition
            ? (ts.SyntaxKind[definition.kind] ?? 'reference')
            : 'reference',
          range: { start: position, end: positionOf(file, node.end) },
          preview: sourceLine.trim(),
          previewColumn,
        });
      }
    }
    return {
      complete: this.complete,
      references: [...references.values()].sort(
        (a, b) =>
          a.path.localeCompare(b.path) ||
          a.range.start.line - b.range.start.line ||
          a.range.start.column - b.range.start.column,
      ),
    };
  }

  async lenses(path: string): Promise<ReferenceLens[]> {
    const source = await (await this.program()).getSourceFile(`/${path}`);
    if (!source) return [];
    const lenses: ReferenceLens[] = [];
    for (const statement of source.statements) {
      const exported =
        ts.canHaveModifiers(statement) &&
        statement.modifiers?.find(
          (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
        );
      if (!exported) continue;
      const line = positionOf(source, exported.getStart()).line;
      for (const { name, kind } of exportedNames(statement)) {
        const start = positionOf(source, name.getStart());
        const { complete, references } = await this.find({ path, ...start });
        lenses.push({
          line,
          count: references.length,
          complete,
          definition: {
            path,
            name: name.text,
            kind,
            range: { start, end: positionOf(source, name.end) },
          },
        });
      }
    }
    return lenses;
  }
}

function exportedNames(statement: ts.Statement) {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.flatMap((declaration) => {
      if (!ts.isIdentifier(declaration.name)) return [];
      const kind =
        declaration.initializer && ts.isFunctionLike(declaration.initializer)
          ? 'function'
          : 'variable';
      return [{ name: declaration.name, kind }];
    });
  }
  if (
    ts.isClassDeclaration(statement) ||
    ts.isFunctionDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isEnumDeclaration(statement)
  ) {
    const kind = exportedKinds.get(statement.kind);
    if (statement.name && kind) return [{ name: statement.name, kind }];
  }
  return [];
}

function nativeOptions(
  options: Awaited<ReturnType<typeof compilerOptions>>,
): RawCompilerOptions {
  const {
    baseUrl,
    paths,
    target,
    module,
    moduleResolution,
    jsx,
    customConditions,
  } = options;
  const aliasRoot =
    baseUrl ??
    ('pathsBasePath' in options && typeof options.pathsBasePath === 'string'
      ? options.pathsBasePath
      : '/');
  const aliases = Object.fromEntries(
    Object.entries(paths ?? {}).map(([key, values]) => [
      key,
      values.map((value) =>
        value.startsWith('/')
          ? value
          : `${aliasRoot.replace(/\/$/, '')}/${value}`,
      ),
    ]),
  );
  if (baseUrl && !aliases['*'])
    aliases['*'] = [`${baseUrl.replace(/\/$/, '')}/*`];
  return {
    target: target as number as RawCompilerOptions['target'],
    module: module as RawCompilerOptions['module'],
    moduleResolution:
      moduleResolution as number as RawCompilerOptions['moduleResolution'],
    jsx: jsx as RawCompilerOptions['jsx'],
    customConditions,
    paths: aliases,
    allowJs: true,
    noLib: true,
    types: [],
  };
}
