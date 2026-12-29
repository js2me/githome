import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { LocalErrorCode } from '../../src/shared/lib/local-copies/types';

const exec = promisify(execFile);

export class LocalCopyError extends Error {
  constructor(readonly code: LocalErrorCode) {
    super(code);
  }
}

const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
  GIT_OPTIONAL_LOCKS: '0',
  GIT_TERMINAL_PROMPT: '0',
  GIT_NO_LAZY_FETCH: '1',
  GIT_NO_REPLACE_OBJECTS: '1',
  GIT_PROTOCOL_FROM_USER: '0',
  LC_ALL: 'C',
};

export const git = async (
  cwd: string,
  args: string[],
  options: { timeout?: number; allowMissing?: boolean; maxBuffer?: number; overrides?: string[] } = {},
) => {
  try {
    const { stdout } = await exec(
      'git',
      [
        '--literal-pathspecs',
        '-c',
        'core.fsmonitor=false',
        '-c',
        'protocol.allow=never',
        '-c',
        'submodule.recurse=false',
        ...(options.overrides ?? []),
        ...args,
      ],
      {
        cwd,
        env,
        encoding: 'utf8',
        timeout: options.timeout ?? 10000,
        maxBuffer: options.maxBuffer ?? 16 * 1024 * 1024,
        windowsHide: true,
      },
    );
    return stdout;
  } catch (cause) {
    const { code } = cause as NodeJS.ErrnoException;
    if (code === 'ENOENT') throw new LocalCopyError('gitMissing');
    if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') throw new LocalCopyError('tooLarge');
    if (options.allowMissing && Number(code) === 1) return '';
    throw new LocalCopyError('gitFailed');
  }
};

export const fields = (output: string) => output.split('\0').slice(0, -1);
export const line = (output: string) => output.replace(/\r?\n$/, '');

export async function filterOverrides(root: string) {
  const keys = fields(
    await git(root, ['config', '--null', '--name-only', '--get-regexp', '^filter\\.'], {
      allowMissing: true,
    }),
  );
  return [...new Set(keys)].flatMap((key) =>
    /\.(?:process|clean|smudge|required)$/i.test(key)
      ? ['-c', `${key}=${key.toLowerCase().endsWith('.required') ? 'false' : ''}`]
      : [],
  );
}
