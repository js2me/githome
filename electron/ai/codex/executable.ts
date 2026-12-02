import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, readdir, realpath, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join, sep } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
const windows = process.platform === "win32";

export interface CodexStatus {
  installed: boolean;
  loggedIn: boolean;
  version?: string;
  error?: string;
}

function nativeLayout() {
  const arm64 = process.arch === "arm64";
  const architecture = arm64 ? "arm64" : "x64";
  const target = arm64 ? "aarch64" : "x86_64";
  const triple = (
    {
      win32: `${target}-pc-windows-msvc`,
      darwin: `${target}-apple-darwin`,
      linux: `${target}-unknown-linux-musl`,
    } as Partial<Record<NodeJS.Platform, string>>
  )[process.platform];
  return { triple, platformPackage: `codex-${process.platform}-${architecture}` };
}

async function defaultDirectories(): Promise<string[]> {
  const home = homedir();
  const nvm = join(process.env.NVM_DIR || join(home, ".nvm"), "versions", "node");
  const fnm = join(
    process.env.FNM_DIR || join(home, ".local", "share", "fnm"),
    "node-versions",
  );
  const [nvmVersions, fnmVersions] = await Promise.all([
    readdir(nvm).catch(() => []),
    readdir(fnm).catch(() => []),
  ]);
  const versions = (entries: string[]) =>
    entries
      .filter((entry) => /^v\d+\.\d+\.\d+$/.test(entry))
      .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return [
    ...(process.env.PATH ?? process.env.Path ?? "").split(delimiter),
    join(home, ".local", "bin"),
    join(home, ".npm-global", "bin"),
    join(home, ".volta", "bin"),
    join(home, ".bun", "bin"),
    ...(windows && process.env.APPDATA ? [join(process.env.APPDATA, "npm")] : []),
    ...(windows && process.env.LOCALAPPDATA
      ? [join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Links")]
      : []),
    ...(process.platform === "darwin" ? ["/opt/homebrew/bin", "/usr/local/bin"] : []),
    ...versions(nvmVersions).map((entry) => join(nvm, entry, "bin")),
    ...versions(fnmVersions).map((entry) => join(fnm, entry, "installation", "bin")),
  ].filter(isAbsolute);
}

async function ensureExecutable(path: string): Promise<void> {
  await access(path, windows ? constants.F_OK : constants.X_OK);
  if (!(await stat(path)).isFile()) throw new Error("Not an executable file.");
}

async function unwrapNpmExecutable(candidate: string): Promise<string> {
  const { triple, platformPackage } = nativeLayout();
  if (!triple || windows) return candidate;
  const launcher = await realpath(candidate);
  if (!launcher.endsWith(["", "@openai", "codex", "bin", "codex.js"].join(sep)))
    return candidate;
  try {
    // The npm launcher needs node in PATH. Use its native binary if installed.
    const packageFile = createRequire(launcher).resolve(
      `@openai/${platformPackage}/package.json`,
    );
    const binary = join(dirname(packageFile), "vendor", triple, "bin", "codex");
    await ensureExecutable(binary);
    return binary;
  } catch {
    return candidate;
  }
}

export async function findCodex(executable?: string): Promise<string> {
  const configuredPath = executable?.trim();
  if (configuredPath && !isAbsolute(configuredPath)) {
    throw new Error("The Codex executable path must be absolute.");
  }
  const filename = windows ? "codex.exe" : "codex";
  const windowsNpmCandidates = (directory: string) => {
    const { triple, platformPackage } = nativeLayout();
    if (!triple) return [];
    const packages = join(directory, "node_modules", "@openai");
    // npm's .cmd shim needs a shell. Prefer the real executable and pass arguments directly.
    return [
      join(packages, platformPackage),
      join(packages, "codex", "node_modules", "@openai", platformPackage),
      join(packages, "codex"),
    ].map((packageDir) => join(packageDir, "vendor", triple, "bin", filename));
  };
  const candidates = configuredPath
    ? windows && /\.cmd$/i.test(configuredPath)
      ? windowsNpmCandidates(dirname(configuredPath))
      : [configuredPath]
    : (await defaultDirectories()).flatMap((directory) => [
        join(directory, filename),
        ...(windows ? windowsNpmCandidates(directory) : []),
      ]);

  for (const candidate of new Set(candidates)) {
    try {
      await ensureExecutable(candidate);
      return await unwrapNpmExecutable(candidate);
    } catch {
      // Try the next PATH entry or installation directory.
    }
  }
  throw new Error("Codex CLI was not found. Install Codex or select its executable.");
}

export async function getCodexStatus(executable?: string): Promise<CodexStatus> {
  const options = {
    cwd: homedir(),
    timeout: 8_000,
    maxBuffer: 64 * 1024,
    windowsHide: true,
  };
  try {
    const command = await findCodex(executable);
    const { stdout } = await exec(command, ["--version"], options);
    const version = stdout.match(/\bcodex(?:-cli)?\s+(\S+)/)?.[1];
    if (!version)
      throw new Error("The selected executable did not report a Codex CLI version.");
    try {
      await exec(command, ["login", "status"], options);
      return { installed: true, loggedIn: true, version };
    } catch (error) {
      if ((error as { code?: number | string }).code === 1) {
        return { installed: true, loggedIn: false, version };
      }
      return {
        installed: true,
        loggedIn: false,
        version,
        error: "Could not check Codex login status.",
      };
    }
  } catch (error) {
    return { installed: false, loggedIn: false, error: (error as Error).message };
  }
}
