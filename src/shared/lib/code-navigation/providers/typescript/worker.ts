import wasmUrl from '@typescript/typescript-wasip1-wasm/lib/tsc.wasm?url';
import type { Reader } from './configuration';
import { analyze } from './language-service';
import type { FileRequest, WorkerRequest } from './protocol';
import { ReferenceProject } from './references/reference-project';
import {
  loadReferenceSources,
  quickReferencePaths,
} from './references/reference-sources';

let index: ReferenceProject | undefined;
let referenceLookup = Promise.resolve();
let wasm: Promise<WebAssembly.Module> | undefined;

function compilerModule() {
  wasm ??= fetch(wasmUrl)
    .then(async (response) => {
      if (!response.ok)
        throw new Error(`TypeScript WASM unavailable: ${response.status}`);
      if (response.headers.get('Content-Type')?.includes('application/wasm'))
        return WebAssembly.compileStreaming(response);
      return WebAssembly.compile(await response.arrayBuffer());
    })
    .catch((error) => {
      wasm = undefined;
      throw error;
    });
  return wasm;
}

function sourceReader(port: MessagePort) {
  let cancelled = false;
  let pending:
    | { resolve: (files: unknown) => void; reject: (error: Error) => void }
    | undefined;
  const cancellation = new Error('Cancelled');
  port.onmessage = (event) => {
    if (event.data.cancel) {
      cancelled = true;
      pending?.reject(cancellation);
    } else pending?.resolve(event.data.files);
    pending = undefined;
  };
  return <T>(request: FileRequest) =>
    new Promise<T>((resolve, reject) => {
      if (cancelled) {
        reject(cancellation);
        return;
      }
      pending = { resolve: (files) => resolve(files as T), reject };
      port.postMessage(request);
    });
}

async function execute(request: WorkerRequest, port: MessagePort) {
  // Each lookup has its own port, with at most one filesystem request in flight.
  const requestFiles = sourceReader(port);
  const read: Reader = (path) => requestFiles({ kind: 'read', path });

  switch (request.kind) {
    case 'definition':
      return analyze(request.payload, read, async (files) => {
        const project = await ReferenceProject.create(
          files,
          false,
          read,
          await compilerModule(),
        );
        try {
          return await project.definitions(request.payload);
        } finally {
          await project.dispose();
        }
      });
    case 'index': {
      const [{ files, complete }, module] = await Promise.all([
        loadReferenceSources(
          {
            list: () => requestFiles({ kind: 'list' }),
            read: (paths) => requestFiles({ kind: 'readBatch', paths }),
          },
          request.payload.path,
          request.payload.preferredPaths,
        ),
        compilerModule(),
      ]);
      index = await ReferenceProject.create(files, complete, read, module);
      return null;
    }
    case 'quickReferences': {
      const { path, preferredPaths } = request.payload;
      const [{ files }, module] = await Promise.all([
        loadReferenceSources(
          {
            list: async () => quickReferencePaths(path, preferredPaths),
            read: (paths) => requestFiles({ kind: 'readBatch', paths }),
          },
          path,
        ),
        compilerModule(),
      ]);
      if (!files.some(([file]) => file === path))
        throw new Error('Definition source unavailable');
      const project = await ReferenceProject.create(files, false, read, module);
      try {
        return await project.find(request.payload);
      } finally {
        await project.dispose();
      }
    }
    case 'localLenses': {
      const { path } = request.payload;
      const source = await read(path);
      if (source === null) return [];
      const project = await ReferenceProject.create(
        [[path, source]],
        false,
        async () => null,
        await compilerModule(),
      );
      try {
        return await project.lenses(path);
      } finally {
        await project.dispose();
      }
    }
    case 'references':
    case 'lenses': {
      const project = index;
      if (!project) throw new Error('Reference index unavailable');
      const current = referenceLookup.then(async () => {
        await project.include(request.payload.path, read);
        return request.kind === 'references'
          ? project.find(request.payload)
          : project.lenses(request.payload.path);
      });
      referenceLookup = current.then(
        () => undefined,
        () => undefined,
      );
      return current;
    }
  }
}

self.onmessage = ({ data, ports }: MessageEvent<WorkerRequest>) => {
  const [port] = ports;
  void execute(data, port)
    .then(
      (result) => port.postMessage({ result }),
      () => port.postMessage({ error: true }),
    )
    .finally(() => port.close());
};
