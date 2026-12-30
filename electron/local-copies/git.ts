import { isUtf8 } from 'node:buffer';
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

interface GitOptions {
  timeout?: number;
  allowMissing?: boolean;
  maxBuffer?: number;
  overrides?: string[];
  input?: Buffer;
  indexFile?: string;
}

export const gitBytes = async (
  cwd: string,
  args: string[],
  options: GitOptions = {},
) => {
  try {
    const command = exec(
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
        env: options.indexFile ? { ...env, GIT_INDEX_FILE: options.indexFile } : env,
        encoding: 'buffer',
        timeout: options.timeout ?? 10000,
        maxBuffer: options.maxBuffer ?? 16 * 1024 * 1024,
        windowsHide: true,
      },
    );
    let inputError: Error | undefined;
    if (options.input) {
      const stream = command.child.stdin!;
      stream.on('error', (error) => {
        inputError = error;
      });
      stream.end(options.input);
    }
    const { stdout } = await command;
    if (inputError) throw inputError;
    return stdout;
  } catch (cause) {
    const { code, stderr } = cause as NodeJS.ErrnoException & { stderr?: Buffer };
    if (
      code === 'EACCES' ||
      code === 'EPERM' ||
      /Permission denied|detected dubious ownership|Operation not permitted/.test(stderr?.toString() ?? '')
    ) throw new LocalCopyError('folderUnavailable');
    if (code === 'ENOENT') throw new LocalCopyError('gitMissing');
    if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') throw new LocalCopyError('tooLarge');
    if (options.allowMissing && Number(code) === 1) return Buffer.alloc(0);
    throw new LocalCopyError('gitFailed');
  }
};

export const git = async (cwd: string, args: string[], options?: GitOptions) =>
  (await gitBytes(cwd, args, options)).toString('utf8');

export const fields = (output: string) => output.split('\0').slice(0, -1);
export const line = (output: string) => output.replace(/\r?\n$/, '');

export async function filterOverrides(root: string) {
  const raw = await gitBytes(root, ['config', '--null', '--name-only', '--get-regexp', '^filter\\.'], {
    allowMissing: true,
  });
  const keys = fields(raw.toString('utf8')).filter((key) =>
    /\.(?:process|clean|smudge|required)$/i.test(key),
  );
  // Git splits -c at the first '='. A lossy or ambiguous key could leave
  // a driver's clean command enabled even for a read-only status scan.
  if (!isUtf8(raw) || keys.some((key) => key.includes('=')))
    throw new LocalCopyError('checkoutFilter');
  return [...new Set(keys)].flatMap((key) => [
    '-c',
    `${key}=${key.toLowerCase().endsWith('.required') ? 'false' : ''}`,
  ]);
}
