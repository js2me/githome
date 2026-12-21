/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { wasmURL } from '@typescript/typescript-wasip1-wasm';
import { expect, it } from 'vitest';
import { ReferenceProject } from './reference-project';

const paths = {
  'src/service.ts': `export interface Request { route: string }
export class Service {
  route = '/items';
  load(value: Request) { return this.route + value.route; }
}
export function createService() { return new Service(); }`,
  'src/consumer.ts': `import { createService as create } from '@/public';
const service = create();
service.load({ route: '/api' });
console.log(service.route);
class Unrelated { load(){} }
new Unrelated().load();`,
  'src/public.ts': "export { createService } from './service';",
};

const wasm = readFile(wasmURL).then((bytes) => WebAssembly.compile(bytes));

async function createProject(complete = true) {
  return ReferenceProject.create(
    Object.entries(paths),
    complete,
    async (path) =>
      path === 'tsconfig.json'
        ? '{"compilerOptions":{"paths":{"@/*":["src/*"]}}}'
        : null,
    await wasm,
  );
}

it('indexes named exports and resolves aliased usages in unchanged files', async () => {
  const project = await createProject();
  const lenses = await project.lenses('src/service.ts');
  expect(lenses.map((item) => [item.definition.name, item.line])).toEqual([
    ['Request', 1],
    ['Service', 2],
    ['createService', 6],
  ]);
  const factory = lenses[2].definition;
  const found = await project.find({
    path: factory.path,
    ...factory.range.start,
  });
  expect(found.complete).toBe(true);
  expect(found.references).toContainEqual(
    expect.objectContaining({
      path: 'src/consumer.ts',
      name: 'create',
      preview: 'const service = create();',
    }),
  );
  expect(lenses[2].count).toBe(found.references.length);
  expect(found.references).not.toContainEqual(
    expect.objectContaining({
      path: 'src/service.ts',
      name: 'createService',
    }),
  );
  await project.dispose();
});

it('finds method and property usages without mixing in unrelated members', async () => {
  const project = await createProject(false);
  const path = 'src/service.ts';
  const method = await project.find({ path, line: 4, column: 2 });
  expect(method.complete).toBe(false);
  expect(method.references.map((ref) => ref.preview)).toEqual([
    "service.load({ route: '/api' });",
  ]);
  expect(
    (await project.find({ path, line: 3, column: 2 })).references.map(
      (ref) => ref.preview,
    ),
  ).toEqual([
    'console.log(service.route);',
    'load(value: Request) { return this.route + value.route; }',
  ]);
  await project.dispose();
});

it('opens the original definition of an aliased import through TypeScript 7', async () => {
  const project = await createProject();
  try {
    expect(
      await project.definitions({
        path: 'src/consumer.ts',
        line: 2,
        column: 16,
      }),
    ).toEqual([
      expect.objectContaining({
        name: 'createService',
        path: 'src/service.ts',
        range: {
          start: { line: 6, column: 16 },
          end: { line: 6, column: 29 },
        },
      }),
    ]);
  } finally {
    await project.dispose();
  }
});
