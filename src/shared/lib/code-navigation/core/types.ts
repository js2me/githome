// Lines are one-based, columns are zero-based UTF-16 offsets. End is exclusive.
export interface Position {
  line: number;
  column: number;
}
export interface SourceRange {
  start: Position;
  end: Position;
}
export type SymbolKind = string;
export interface DefinitionRequest extends Position {
  path: string;
}
export interface Definition {
  path: string;
  range: SourceRange;
  name: string;
  kind: SymbolKind;
}

export interface CodeReference extends Definition {
  preview: string;
  previewColumn?: number;
}

export interface ReferenceResult {
  references: CodeReference[];
  complete: boolean;
}

export interface ReferenceLens {
  definition: Definition;
  line: number;
  count: number;
  complete: boolean;
}
