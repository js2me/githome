import type {
  CodeNavigationProvider,
  NavigationContext,
} from '../../core/provider';
import type { Definition, DefinitionRequest } from '../../core/types';

export class TypeScriptProvider implements CodeNavigationProvider {
  readonly id = 'typescript';
  readonly extensions = [
    '.js',
    '.jsx',
    '.ts',
    '.tsx',
    '.mjs',
    '.cjs',
    '.mts',
    '.cts',
  ];
  private worker?: Worker;
  private lifetime = new AbortController();
  async resolveDefinition(
    request: DefinitionRequest,
    context: NavigationContext,
  ) {
    const signal = AbortSignal.any([context.signal, this.lifetime.signal]);
    signal.throwIfAborted();
    this.worker ??= new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    });
    const worker = this.worker;
    const { port1, port2 } = new MessageChannel();
    const deferred = Promise.withResolvers<Definition[]>();
    const { resolve, reject } = deferred;

    const fail = () => {
      this.worker = undefined;
      worker.terminate();
      reject(new Error('Navigation worker failed'));
    };
    const cancel = () => reject(signal.reason);
    try {
      worker.addEventListener('error', fail);
      signal.addEventListener('abort', cancel);
      port1.onmessage = ({ data }) => {
        if (data.error) reject(new Error('Cannot resolve definition'));
        else if (data.definitions) resolve(data.definitions);
        else
          void context.fs
            .readFile(data.path)
            .then((text) => port1.postMessage({ text }), reject);
      };
      port1.onmessageerror = fail;
      worker.postMessage(request, [port2]);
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
  dispose() {
    this.lifetime.abort();
    this.worker?.terminate();
    this.worker = undefined;
  }
}
