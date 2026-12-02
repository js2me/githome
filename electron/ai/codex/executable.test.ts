import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findCodex } from "./executable";

vi.mock("node:os", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:os")>()),
  homedir: vi.fn(),
}));

let testHome: string | undefined;

afterEach(async () => {
  vi.unstubAllEnvs();
  if (testHome) await rm(testHome, { recursive: true, force: true });
  testHome = undefined;
});

describe("Codex CLI discovery", () => {
  it("finds the user local install for GUI launches without PATH", async () => {
    testHome = await mkdtemp(join(tmpdir(), "githome-codex-home-"));
    vi.mocked(homedir).mockReturnValue(testHome);
    vi.stubEnv("PATH", "");
    const localBin = join(testHome, ".local", "bin");
    const executable = join(
      localBin,
      process.platform === "win32" ? "codex.exe" : "codex",
    );
    await mkdir(localBin, { recursive: true });
    await writeFile(executable, "", { mode: 0o700 });
    await expect(findCodex()).resolves.toBe(executable);
  });

  it("does not execute a name or command supplied as a configuration path", async () => {
    await expect(findCodex("codex --version")).rejects.toThrow("must be absolute");
  });

  it("finds a version-manager installation not visible to the desktop PATH", async () => {
    const home = await mkdtemp(join(tmpdir(), "githome-codex-home-"));
    testHome = home;
    vi.mocked(homedir).mockReturnValue(home);
    vi.stubEnv("PATH", "");
    vi.stubEnv("NVM_DIR", join(home, ".nvm"));
    vi.stubEnv("FNM_DIR", join(home, ".fnm"));
    const filename = process.platform === "win32" ? "codex.exe" : "codex";
    const install = async (version: string) => {
      const bin = join(home, ".nvm", "versions", "node", version, "bin");
      const executable = join(bin, filename);
      await mkdir(bin, { recursive: true });
      await writeFile(executable, "", { mode: 0o700 });
      return executable;
    };
    await install("v9.0.0");
    const newer = await install("v22.0.0");
    await expect(findCodex()).resolves.toBe(newer);
  });
});
