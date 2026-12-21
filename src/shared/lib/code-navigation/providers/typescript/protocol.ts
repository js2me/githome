import type {
  Definition,
  DefinitionRequest,
  ReferenceLens,
  ReferenceResult,
} from '../../core/types';

export type Operations = {
  definition: { payload: DefinitionRequest; result: Definition[] };
  index: {
    payload: { path: string; preferredPaths: readonly string[] };
    result: null;
  };
  quickReferences: {
    payload: DefinitionRequest & { preferredPaths: readonly string[] };
    result: ReferenceResult;
  };
  references: { payload: DefinitionRequest; result: ReferenceResult };
  lenses: { payload: { path: string }; result: ReferenceLens[] };
  localLenses: { payload: { path: string }; result: ReferenceLens[] };
};

export type WorkerRequest = {
  [Kind in keyof Operations]: {
    kind: Kind;
    payload: Operations[Kind]['payload'];
  };
}[keyof Operations];

export type FileRequest =
  | { kind: 'read'; path: string }
  | { kind: 'readBatch'; paths: string[] }
  | { kind: 'list' };
