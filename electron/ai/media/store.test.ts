import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import type { AiMediaAttachment } from "../../../src/shared/lib/ai/media";
import { storeAiMedia } from "./store";
import { isAiMediaBatch } from "./validate";

const bytes = new Uint8Array([1, 2, 3]).buffer;
const image: AiMediaAttachment = { name: "../../screen.png", type: "image/png", bytes };

it("validates attachment bytes rather than renderer-supplied paths", () => {
  expect(isAiMediaBatch([image])).toBe(true);
  expect(isAiMediaBatch([{ name: "image.png", type: "image/png", path: "/etc/passwd" }])).toBe(false);
  expect(isAiMediaBatch([{ ...image, type: "image/svg+xml" }])).toBe(false);
  expect(isAiMediaBatch([{ ...image, frames: [{ seconds: 1, bytes }] }])).toBe(false);
  expect(isAiMediaBatch(Array.from({ length: 5 }, () => image))).toBe(false);
});

it("stores original media and sampled frames outside the repository under generated paths", async () => {
  const root = await mkdtemp(join(tmpdir(), "githome-media-test-"));
  try {
    const { files, images, discard } = await storeAiMedia(root, [
      image,
      { name: "demo.webm", type: "video/webm", bytes, frames: [{ seconds: 1, bytes }] },
    ], new AbortController().signal);
    expect(files[0].name).toBe(image.name);
    expect(dirname(dirname(files[0].path))).toBe(join(root, "attachments"));
    expect(files[0].path).toMatch(/attachment-1\.png$/);
    expect(files[1].path).toMatch(/attachment-2\.webm$/);
    expect(images).toEqual([files[0].path, files[1].frames?.[0].path]);
    for (const path of [...images, files[1].path]) {
      expect(await readFile(path)).toEqual(Buffer.from(bytes));
      if (process.platform !== "win32") expect((await stat(path)).mode & 0o222).toBe(0);
    }
    await discard();
    await expect(stat(files[0].path)).rejects.toMatchObject({ code: "ENOENT" });
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});
