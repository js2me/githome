import { expect, it } from 'vitest';
import { analyze } from './language-service';

function resolve(
  text: string,
  files: Record<string, string> = {},
  path = 'main.ts',
) {
  const column = text.indexOf('|');
  const sources: Record<string, string> = {
    [path]: text.replace('|', ''),
    ...files,
  };
  return analyze(
    { path, line: 1, column },
    async (name) => sources[name] ?? null,
  );
}

it('finds the nearest declaration without fetching unrelated modules', async () => {
  const result = await resolve(
    'const go=()=>1; function outer(){function go(){}; |go()}',
  );
  expect(result[0]?.range.start.column).toBe(42);
});
it.each(['src', 'other'])(
  'follows paths inherited from a config in revision %s',
  async (dir) => {
    const result = await resolve("import {build as run} from '@/lib'; |run()", {
      'tsconfig.json': '{ // comment\n "extends":"./config/base", }',
      'config/base.json': JSON.stringify({
        compilerOptions: { baseUrl: '..', paths: { '@/*': [`${dir}/*`] } },
      }),
      [`${dir}/lib/index.ts`]: "export {build} from './build'",
      [`${dir}/lib/build.ts`]: 'export const build=()=>42;',
    });
    expect(result[0]?.path).toBe(`${dir}/lib/build.ts`);
  },
);
const classes = {
  'api.ts':
    "import {Base} from './base'; export class Api extends Base { static create(){} }",
  'base.ts': 'export class Base { load(){} }',
};
it.each([
  ['new |Api()', 'api.ts'],
  ['Api.|create()', 'api.ts'],
  ['const a=new Api(); a.|load()', 'base.ts'],
  ['class Child extends Api {go(){this.|load()}}', 'base.ts'],
])('resolves %s', async (code, path) => {
  expect(
    (await resolve(`import {Api} from './api'; ${code}`, classes))[0]?.path,
  ).toBe(path);
});
it('resolves a JSX component with jsconfig aliases', async () => {
  expect(
    (
      await resolve(
        "import Card from '@/Card'; const view=<|Card/>",
        {
          'jsconfig.json': '{"compilerOptions":{"paths":{"@/*":["src/*"]}}}',
          'src/Card.jsx': 'export default function Card(){return null}',
        },
        'main.jsx',
      )
    )[0]?.path,
  ).toBe('src/Card.jsx');
});
it('terminates cyclic reexports', async () => {
  expect(
    await resolve("import {f} from './a'; |f()", {
      'a.ts': "export * from './b'",
      'b.ts': "export * from './a'",
    }),
  ).toEqual([]);
});

it.each(['.mts', '.cts', '.mjs', '.cjs', '.ts', '.tsx', '.js', '.jsx'])(
  'resolves a function in %s',
  async (extension) => {
    const [found] = await resolve(
      'const run=()=>0; |run()',
      {},
      `demo${extension}`,
    );
    expect(found?.name).toBe('run');
  },
);
it.each([
  'const k: |User = {id:1}',
  'const role=|Role.Admin',
  'const item: |Item = 3',
  'const v=|answer',
])('resolves imported types and constants in %s', async (code) => {
  const [found] = await resolve(
    `import {User, Role, Item, answer} from './types'; ${code}`,
    {
      'types.ts':
        'export interface User{id:number}; export enum Role{Admin};export type Item=number; export const answer=42',
    },
  );
  expect(found?.path).toBe('types.ts');
});
it('does not request unrelated imports for a local call or comment', async () => {
  const text = "import {f} from './unrelated'; function go(){} go(); // go()";
  const read = async (path: string) => {
    expect(['main.ts', 'tsconfig.json', 'jsconfig.json']).toContain(path);
    return path === 'main.ts' ? text : null;
  };
  expect(
    await analyze(
      { path: 'main.ts', line: 1, column: text.indexOf('go();') },
      read,
    ),
  ).toHaveLength(1);
  expect(
    await analyze(
      { path: 'main.ts', line: 1, column: text.lastIndexOf('go()') },
      read,
    ),
  ).toHaveLength(0);
});
it('follows separate imports and renamed exports', async () => {
  const result = await resolve("import {run} from './index'; |run()", {
    'index.ts': "import {build} from './helpers'; export {build as run}",
    'helpers.ts': 'export function build(){}',
  });
  expect(result[0]?.path).toBe('helpers.ts');
});
it('follows an imported service on a class property', async () => {
  const result = await resolve(
    "import {Api} from './api'; class Page { constructor(private service: Api){} run(){this.service.|load()} }",
    classes,
  );
  expect(result[0]?.path).toBe('base.ts');
});
it('resolves a method on a CommonJS module', async () => {
  const result = await resolve(
    "const api=require('./api'); api.|run()",
    {
      'api.cjs': 'exports.run=function(){}',
      'api.js': 'exports.run=function(){}',
    },
    'main.cjs',
  );
  expect(result[0]?.path).toBe('api.js');
});

it('follows the imported type of a destructured parameter', async () => {
  const [found] = await resolve(
    "import type { Order } from './orders'; export function OrderCard({ order }: { order: Order }) { return <span>{order.|status}</span>; }",
    { 'orders.ts': "export interface Order { status: 'pending' | 'shipped' }" },
    'order-card.tsx',
  );
  expect(found).toMatchObject({ path: 'orders.ts', name: 'status' });
});
