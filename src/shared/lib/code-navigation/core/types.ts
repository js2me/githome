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
