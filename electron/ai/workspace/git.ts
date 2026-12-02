import { spawn } from 'node:child_process';
import { devNull } from 'node:os';

export interface GitCredentials {
  username: string;
  token: string;
}

export interface GitOptions {
  credentials?: GitCredentials;
  signal?: AbortSignal;
  readUserConfig?: boolean;
}

export class GitError extends Error {
  constructor(readonly kind: 'missing' | 'failed') {
    super(kind === 'missing' ? 'Git was not found on this computer.' : 'Git could not complete the operation.');
  }
}

const gitEnvironment = ({ credentials, readUserConfig }: GitOptions): NodeJS.ProcessEnv => {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (!/^GIT_/i.test(name)) env[name] = value;
  }
  env.GIT_CONFIG_NOSYSTEM = '1';
  if (!readUserConfig) env.GIT_CONFIG_GLOBAL = devNull;
  env.GIT_TERMINAL_PROMPT = '0';
  if (credentials) {
    const basic = Buffer.from(`${credentials.username}:${credentials.token}`).toString('base64');
    env.GIT_CONFIG_COUNT = '1';
    env.GIT_CONFIG_KEY_0 = 'http.extraHeader';
    env.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${basic}`;
  }
  return env;
};

export const runGit = (args: string[], options: GitOptions = {}): Promise<string> => {
  const { signal } = options;
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(
      'git',
      [
        '-c',
        'protocol.allow=never',
        '-c',
        'protocol.https.allow=always',
        '-c',
        'credential.helper=',
        '-c',
        'http.followRedirects=false',
        '-c',
        'http.lowSpeedLimit=1',
        '-c',
        'http.lowSpeedTime=30',
        ...args,
      ],
      { env: gitEnvironment(options), signal, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
    );
    let stdout = '';
    let error: NodeJS.ErrnoException | undefined;
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      if (stdout.length < 4096) stdout = (stdout + chunk).slice(0, 4096);
    });
    child.on('error', (cause: NodeJS.ErrnoException) => {
      error = cause;
    });
    child.on('close', (code) => {
      if (signal?.aborted) reject(signal.reason);
      else if (error?.code === 'ENOENT') reject(new GitError('missing'));
      else if (error || code !== 0) reject(new GitError('failed'));
      else resolve(stdout.trim());
    });
  });
};
