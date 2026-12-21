import type {
  CodeNavigationProvider,
  NavigationContext,
} from '../../core/provider';
import type {
  DefinitionRequest,
  ReferenceLens,
  ReferenceResult,
} from '../../core/types';
import { typescriptExtensions } from './extensions';
import type { FileRequest, Operations } from './protocol';

const mayHaveReferenceLens = (text: string) =>
  /^\s*export\b(?:\s+(?:default|declare|abstract|async))*\s*(?:(?:class|function|interface|type|enum|const|let|var)\b|$)/.test(
    text,
  );

export class TypeScriptProvider implements CodeNavigationProvider {
  readonly id = 'typescript';
  readonly extensions = typescriptExtensions;
  readonly mayHaveReferenceLens = mayHaveReferenceLens;
  private worker?: Worker;
  private lifetime = new AbortController();
  private indexing?: Promise<null>;

  resolveDefinition(request: DefinitionRequest, context: NavigationContext) {
    return this.invoke('definition', request, context);
  }

  async findReferences(
    request: DefinitionRequest,
    context: NavigationContext,
    onPartial?: (result: ReferenceResult) => void,
  ) {
    const controller = new AbortController();
    const signal = AbortSignal.any([context.signal, controller.signal]);
    const scoped = { ...context, signal };
    const full = this.ensureIndex(request.path, scoped).then(() =>
      this.invoke('references', request, scoped),
    );
    const quick = Promise.withResolvers<ReferenceResult>();
    const startQuick = setTimeout(() => {
      void this.invoke(
        'quickReferences',
        {
          ...request,
          preferredPaths: context.preferredPaths ?? [],
        },
        scoped,
      ).then(quick.resolve, quick.reject);
    }, 750);
    try {
      const initial = await waitForFirstReferences(
        Promise.any([
          full.then((result) => ({ result, partial: false })),
          quick.promise.then((result) => ({ result, partial: true })),
        ]),
        signal,
      );
      if (!initial.partial) return initial.result;
      onPartial?.(initial.result);
      const result = await full.catch(() => initial.result);
      return retainQuickMatches(result, initial.result);
    } finally {
      clearTimeout(startQuick);
      controller.abort();
    }
  }

  async listReferenceLenses(
    path: string,
    context: NavigationContext,
    onPartial?: (lenses: ReferenceLens[]) => void,
  ) {
    const localController = new AbortController();
    const signal = AbortSignal.any([context.signal, localController.signal]);
    let local: Promise<ReferenceLens[]> | undefined;
    const localLenses = () =>
      (local ??= this.invoke('localLenses', { path }, { ...context, signal }));
    // Large repositories can take minutes to index through GitLab's file API.
    const timer =
      onPartial &&
      setTimeout(() => {
        void localLenses().then(
          (lenses) => {
            if (!signal.aborted && lenses.length) onPartial(lenses);
          },
          () => undefined,
        );
      }, 1500);

    try {
      await this.ensureIndex(path, context);
      return await this.invoke('lenses', { path }, context);
    } catch {
      context.signal.throwIfAborted();
      return await localLenses();
    } finally {
      clearTimeout(timer);
      localController.abort();
    }
  }

  private async ensureIndex(path: string, context: NavigationContext) {
    context.signal.throwIfAborted();
    if (!this.indexing) {
      const signal = this.lifetime.signal;
      const fs = context.sharedFS ?? context.fs;
      this.indexing = this.invoke(
        'index',
        { path, preferredPaths: context.preferredPaths ?? [] },
        { fs, signal },
      ).catch((error) => {
        this.indexing = undefined;
        throw error;
      });
    }
    const cancel = Promise.withResolvers<never>();
    const onAbort = () => cancel.reject(context.signal.reason);
    context.signal.addEventListener('abort', onAbort, { once: true });
    try {
      await Promise.race([this.indexing, cancel.promise]);
    } finally {
      context.signal.removeEventListener('abort', onAbort);
    }
  }

  private async invoke<Kind extends keyof Operations>(
    kind: Kind,
    payload: Operations[Kind]['payload'],
    context: NavigationContext,
  ) {
    const signal = AbortSignal.any([context.signal, this.lifetime.signal]);
    signal.throwIfAborted();
    this.worker ??= new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    });
    const worker = this.worker;
    const { port1, port2 } = new MessageChannel();
    const deferred = Promise.withResolvers<Operations[Kind]['result']>();
    const { resolve, reject } = deferred;

    const fail = () => {
      if (this.worker === worker) {
        this.worker = undefined;
        this.indexing = undefined;
      }
      worker.terminate();
      reject(new Error('Navigation worker failed'));
    };
    const cancel = () => reject(signal.reason);
    try {
      worker.addEventListener('error', fail);
      signal.addEventListener('abort', cancel);
      port1.onmessage = ({ data }) => {
        if (data.error) reject(new Error('Code navigation request failed'));
        else if ('result' in data) resolve(data.result);
        else
          void this.readSources(data, context).then((files) => {
            if (!signal.aborted) port1.postMessage({ files });
          }, reject);
      };
      port1.onmessageerror = fail;
      worker.postMessage({ kind, payload }, [port2]);
      return await deferred.promise;
    } catch (error) {
      port1.postMessage({ cancel: true });
      throw error;
    } finally {
      signal.removeEventListener('abort', cancel);
      worker.removeEventListener('error', fail);
      port1.close();
    }
  }
  // Keep credential handling, network caching and rate limiting in the repository adapter.
  private async readSources(request: FileRequest, context: NavigationContext) {
    const { fs } = context;
    switch (request.kind) {
      case 'read':
        return fs.readFile(request.path);
      case 'readBatch':
        return Promise.all(
          request.paths.map((path) =>
            fs.readFile(path).catch(() => {
              context.signal.throwIfAborted();
              return null;
            }),
          ),
        );
      case 'list':
        return fs.listSourceFiles?.().catch(() => {
          context.signal.throwIfAborted();
          return undefined;
        });
    }
  }
  dispose() {
    this.lifetime.abort();
    this.worker?.terminate();
    this.worker = undefined;
  }
}

async function waitForFirstReferences<T>(
  task: Promise<T>,
  cancel: AbortSignal,
) {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(12_000)]);
  signal.throwIfAborted();
  const deadline = Promise.withResolvers<never>();
  const abort = () => deadline.reject(signal.reason);
  signal.addEventListener('abort', abort, { once: true });
  try {
    return await Promise.race([task, deadline.promise]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

function retainQuickMatches(
  full: ReferenceResult,
  quick: ReferenceResult,
): ReferenceResult {
  if (full.complete || full === quick) return full;
  const references = new Map(
    [...quick.references, ...full.references].map((ref) => [
      JSON.stringify([ref.path, ref.range.start.line, ref.range.start.column]),
      ref,
    ]),
  );
  return { complete: false, references: [...references.values()] };
}
