import { expect, it, vi } from 'vitest';
import { NavigationEngine } from './engine';
import type { CodeNavigationProvider } from './provider';
import { ProviderRegistry } from './registry';

const request = { path: 'demo.fake', line: 1, column: 0 };
function fixture(content: string) {
  const registry = new ProviderRegistry();
  const readFile = vi.fn(async () => content);
  const provider: CodeNavigationProvider = {
    id: 'test',
    extensions: ['.fake'],
    dispose: vi.fn(),
    async resolveDefinition(point, { fs }) {
      const [name] = await Promise.all([
        fs.readFile(point.path),
        fs.readFile(point.path),
      ]);
      return [
        {
          path: point.path,
          name: name!,
          kind: 'function',
          range: { start: point, end: point },
        },
      ];
    },
  };
  registry.register(provider);
  const engine = new NavigationEngine(registry, () => ({
    readFile,
    fileExists: async () => true,
    readDirectory: async () => [],
  }));
  return { engine, readFile, provider };
}

it('routes requests by extension and isolates sources by engine', async () => {
  const { engine, readFile, provider } = fixture('head');
  const base = fixture('base');
  const signal = new AbortController().signal;
  expect(engine.supports('file.FAKE')).toBe(true);
  expect(
    await engine.resolveDefinition({ ...request, path: 'other.ts' }, signal),
  ).toEqual([]);
  const definitions = await engine.resolveDefinition(request, signal);
  expect(definitions[0].name).toBe('head');
  expect(await engine.resolveDefinition(request, signal)).toBe(definitions);
  expect((await base.engine.resolveDefinition(request, signal))[0].name).toBe(
    'base',
  );
  expect(await engine.readFile(request.path, signal)).toBe('head');
  expect(readFile).toHaveBeenCalledTimes(1);
  engine.dispose();
  expect(provider.dispose).toHaveBeenCalledOnce();
});

it('discards results cancelled during file loading and allows retries', async () => {
  const { engine, readFile } = fixture('old');
  const controller = new AbortController();
  const result = engine.resolveDefinition(request, controller.signal);
  controller.abort();
  await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  await engine.resolveDefinition(request, new AbortController().signal);
  expect(readFile).toHaveBeenCalledTimes(2);
});
