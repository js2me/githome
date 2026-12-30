import { dialog, ipcMain, type BrowserWindow } from 'electron';
import type { LocalCloneRequest } from '../../src/shared/lib/local-copies/clone';
import type { LocalCompareFile, LocalCompareRequest } from '../../src/shared/lib/local-copies/compare';
import type {
  LocalChange,
  LocalCheckout,
  LocalCopyScope,
  LocalResult,
} from '../../src/shared/lib/local-copies/types';
import { listChanges, readDiff } from './changes';
import { checkoutRoot, inspectCheckout } from './checkout';
import { cloneRepository, resolveClone } from './clone/clone';
import { CloneDirectory } from './clone/directory';
import { compareCheckout, compareFile } from './compare/operations';
import { listFiles, readWorkingFile, trackedOrUnignored } from './files';
import { LocalCopyError } from './git';
import type { GitOperation } from '../../src/shared/lib/local-copies/sync';
import { CheckoutBatch } from './sync/batch';
import { syncCheckout } from './sync/operations';
import { LocalCopyStore } from './store';

export function setupLocalCopies(
  file: string,
  getWindow: () => BrowserWindow | null,
  getOrigin: () => string | undefined,
) {
  const store = new LocalCopyStore(file);
  const directory = new CloneDirectory(`${file}.directory`);
  let choosingDirectory = false;
  const chooseDirectory = async () => {
    const window = getWindow();
    if (!window || choosingDirectory) return null;
    choosingDirectory = true;
    try {
      const saved = directory.get();
      const selected = await dialog.showOpenDialog(window, {
        properties: ['openDirectory', 'createDirectory'],
        defaultPath: saved ?? undefined,
      });
      if (selected.canceled || !selected.filePaths[0]) return null;
      return await directory.set(selected.filePaths[0]);
    } finally {
      choosingDirectory = false;
    }
  };
  const batch = new CheckoutBatch(store);
  let choosing = false;
  const pickCopies = async (connectionId: string, find = false) => {
    const window = getWindow();
    if (choosing || !window) return find ? null : [];
    choosing = true;
    try {
      if (find)
        return await batch.find(connectionId, async () => {
          const selection = await dialog.showOpenDialog(window, {
            properties: ['openDirectory'],
          });
          return selection.canceled ? undefined : selection.filePaths[0];
        });
      return await batch.pick(connectionId, async () => {
        const selection = await dialog.showOpenDialog(window, {
          properties: ['openDirectory', 'multiSelections'],
        });
        return selection.canceled ? [] : selection.filePaths;
      });
    } finally {
      choosing = false;
    }
  };
  const inspect = (id: string) => inspectCheckout(store.get(id));
  const rootOf = async (id: string) => {
    const { path } = store.get(id);
    if ((await checkoutRoot(path)) !== path) throw new LocalCopyError('notRepository');
    return path;
  };
  const choose = async (scope: LocalCopyScope) => {
    if (choosing) return null;
    if (
      !scope ||
      typeof scope.connectionId !== 'string' ||
      !scope.connectionId ||
      !Number.isSafeInteger(scope.projectId) ||
      scope.projectId < 1
    )
      throw new LocalCopyError('gitFailed');
    const window = getWindow();
    if (!window) return null;
    choosing = true;
    try {
      const selection = await dialog.showOpenDialog(window, { properties: ['openDirectory'] });
      const picked = selection.filePaths[0];
      if (selection.canceled || !picked) return null;
      const root = await checkoutRoot(picked);
      return inspectCheckout(
        store.prepare({ connectionId: scope.connectionId, projectId: scope.projectId }, root),
      );
    } finally {
      choosing = false;
    }
  };
  const handlers = {
    pickCopies: (connectionId: string) => pickCopies(connectionId),
    findCopies: (connectionId: string) => pickCopies(connectionId, true),
    registerCopy: (id: string, projectId: number, connectionId: string) =>
      batch.register(id, projectId, connectionId),
    entries: (connectionId: string) => store.entriesFor(connectionId),
    sync: (id: string, operation: GitOperation) => syncCheckout(store.get(id), operation),
    compare: (id: string, request: LocalCompareRequest) => compareCheckout(store, id, request),
    compareFile: (id: string, request: LocalCompareRequest, file: LocalCompareFile) =>
      compareFile(store, id, request, file),
    choose,
    getCloneDirectory: () => directory.get(),
    chooseCloneDirectory: chooseDirectory,
    cloneRepository: async (request: LocalCloneRequest) => {
      resolveClone(request);
      const { connectionId, projectId } = request;
      const scope = { connectionId, projectId };
      store.list(scope);
      const root = directory.get() ?? await chooseDirectory();
      if (!root) return null;
      return store.register(scope, await cloneRepository(root, request));
    },
    remember: (id: string) => store.remember(id),
    forget: (id: string) => store.forget(id),
    list: (scope: LocalCopyScope) => store.list(scope),
    inspect,
    files: async (id: string) => listFiles(await rootOf(id)),
    readFile: async (id: string, path: string) => {
      const root = await rootOf(id);
      return (await trackedOrUnignored(root, path))
        ? readWorkingFile(root, path)
        : { kind: 'unavailable' };
    },
    changes: async (id: string) => {
      const checkout = await inspect(id);
      const changes = await listChanges(checkout.entry.path);
      if (JSON.stringify(checkout) !== JSON.stringify(await inspect(id)))
        throw new LocalCopyError('checkoutChanged');
      return { checkout, changes };
    },
    diff: async (id: string, change: LocalChange, expected: LocalCheckout) => {
      const checkout = await inspect(id);
      if (JSON.stringify(checkout) !== JSON.stringify(expected))
        throw new LocalCopyError('checkoutChanged');
      const result = await readDiff(checkout.entry.path, change);
      if (JSON.stringify(checkout) !== JSON.stringify(await inspect(id)))
        throw new LocalCopyError('checkoutChanged');
      return result;
    },
  };
  for (const [key, handler] of Object.entries(handlers)) {
    ipcMain.handle(`local-copies:${key}`, async (event, ...args): Promise<LocalResult<unknown>> => {
      const frame = event.senderFrame;
      const url = frame && URL.parse(frame.url);
      if (
        event.sender !== getWindow()?.webContents ||
        !frame ||
        frame !== event.sender.mainFrame ||
        !url ||
        url.origin !== getOrigin() ||
        url.pathname.startsWith('/git-proxy/')
      )
        return { ok: false, error: 'gitFailed' };
      try {
        const run = handler as (...values: unknown[]) => unknown;
        return { ok: true, value: await run(...args) };
      } catch (error) {
        return { ok: false, error: error instanceof LocalCopyError ? error.code : 'gitFailed' };
      }
    });
  }
}
