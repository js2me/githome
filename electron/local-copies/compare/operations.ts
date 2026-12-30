import { isDeepStrictEqual } from 'node:util';
import {
  type LocalCompareFile,
  type LocalCompareRequest,
  type LocalCompareResult,
  localComparePageSize,
} from '../../../src/shared/lib/local-copies/compare';
import type { LocalFileResult } from '../../../src/shared/lib/local-copies/types';
import { inspectCheckout } from '../checkout';
import { filterOverrides, gitBytes, LocalCopyError } from '../git';
import type { LocalCopyStore } from '../store';
import { safeOptions, upstreamSha } from '../sync/status';
import { type FilePair, listComparedFiles } from './files';
import { readComparedPatch } from './patch';
import { type ComparisonRange, comparisonRange, isObjectId, type Reader } from './range';

type Store = Pick<LocalCopyStore, 'get'>;

function validate(id: string, request: LocalCompareRequest) {
  const target = request?.target;
  if (
    typeof id !== 'string' ||
    !id ||
    request?.expected?.entry?.id !== id ||
    !isObjectId(request.expected.head) ||
    !isObjectId(target?.sha) ||
    (request.commit !== undefined && !isObjectId(request.commit)) ||
    typeof request.reverse !== 'boolean' ||
    typeof request.straight !== 'boolean' ||
    !Number.isSafeInteger(request.page) ||
    request.page < 1 ||
    request.page > Math.floor(0x7fffffff / localComparePageSize) ||
    (target.kind !== 'branch' && target.kind !== 'upstream')
  )
    throw new LocalCopyError('checkoutChanged');
  if (
    target.kind === 'branch' &&
    (typeof target.name !== 'string' ||
      !target.name ||
      target.name.includes('\0') ||
      target.name.length > 4096)
  )
    throw new LocalCopyError('checkoutChanged');
}

async function verify(store: Store, id: string, { expected, target }: LocalCompareRequest) {
  const checkout = await inspectCheckout(store.get(id));
  if (!isDeepStrictEqual(checkout, expected)) throw new LocalCopyError('checkoutChanged');
  const root = checkout.entry.path;
  if (target.kind === 'upstream') {
    if (!checkout.branch || !checkout.tracking || (await upstreamSha(root)) !== target.sha)
      throw new LocalCopyError('checkoutChanged');
  } else {
    // A ref prefix, glob, tag, symbolic reference or revision expression must
    // never substitute for the exact local branch selected in the snapshot.
    const ref = `refs/heads/${target.name}`;
    const found = await gitBytes(
      root,
      [
        'for-each-ref',
        '--count=1',
        '--format=%(refname)%00%(objecttype)%00%(objectname)%00%(symref)',
        ref,
      ],
      { overrides: safeOptions },
    );
    if (!found.equals(Buffer.from(`${ref}\0commit\0${target.sha}\0\n`)))
      throw new LocalCopyError('checkoutChanged');
  }
  if (!isDeepStrictEqual(store.get(id), checkout.entry)) throw new LocalCopyError('checkoutChanged');
  return root;
}

async function compare<T>(
  store: Store,
  id: string,
  request: LocalCompareRequest,
  mode: 'list' | 'patch',
  read: (reader: Reader, range: ComparisonRange, pairs: FilePair[]) => T | Promise<T>,
): Promise<T> {
  validate(id, request);
  const root = await verify(store, id, request);
  const overrides = [
    ...safeOptions,
    ...(await filterOverrides(root)),
    '-c',
    'log.showSignature=false',
    '-c',
    'diff.suppressBlankEmpty=false',
  ];
  try {
    const reader = { root, overrides };
    const range = await comparisonRange(reader, request, mode);
    const pairs = await listComparedFiles(reader, range);
    return await read(reader, range, pairs);
  } finally {
    // Object IDs pin all reads. Discard the result if another client moved
    // either ref, switched checkouts, or the user forgot this local copy.
    await verify(store, id, request);
  }
}

export function compareCheckout(
  store: Store,
  id: string,
  request: LocalCompareRequest,
): Promise<LocalCompareResult> {
  return compare(store, id, request, 'list', (_, range, pairs) => ({
    ...range,
    files: pairs.map(({ file }) => file),
  }));
}

export function compareFile(
  store: Store,
  id: string,
  request: LocalCompareRequest,
  file: LocalCompareFile,
): Promise<LocalFileResult> {
  return compare<LocalFileResult>(store, id, request, 'patch', (reader, range, pairs) => {
    const pair = pairs.find(
      ({ file: current }) =>
        file &&
        current.path === file.path &&
        current.oldPath === file.oldPath &&
        current.status === file.status &&
        current.a_mode === file.a_mode &&
        current.b_mode === file.b_mode,
    );
    return pair ? readComparedPatch(reader, range, pair) : { kind: 'unavailable' };
  });
}
