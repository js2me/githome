import type {
  CodeNavigationProvider,
  NavigationContext,
} from '../../core/provider';
import type { DefinitionRequest, ReferenceLens } from '../../core/types';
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

  async findReferences(request: DefinitionRequest, context: NavigationContext) {
    await this.ensureIndex(request.path, context);
    return this.invoke('references', request, context);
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
      this.indexing = this.invoke('index', { path }, { fs, signal }).catch(
        (error) => {
          this.indexing = undefined;
          throw error;
        },
      );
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
