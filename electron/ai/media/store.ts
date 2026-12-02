import { lstat, mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  AI_MEDIA_EXTENSIONS,
  type AiMediaAttachment,
} from "../../../src/shared/lib/ai/media";

interface StoredMedia {
  name: string;
  path: string;
  kind: "image" | "video";
  frames?: { seconds: number; path: string }[];
}

export async function storeAiMedia(
  cacheDirectory: string,
  attachments: readonly AiMediaAttachment[],
  signal: AbortSignal,
) {
  const root = join(cacheDirectory, "attachments");
  signal.throwIfAborted();
  await mkdir(root, { recursive: true, mode: 0o700 });
  if (!(await lstat(root)).isDirectory()) throw new Error("Invalid attachment directory");
  const directory = await mkdtemp(join(await realpath(root), "turn-"));
  const discard = () => rm(directory, { force: true, recursive: true }).catch(() => {});
  const files: StoredMedia[] = [];
  const images: string[] = [];
  const save = async (filename: string, bytes: ArrayBuffer) => {
    const path = join(directory, filename);
    await writeFile(path, new Uint8Array(bytes), { flag: "wx", mode: 0o400, signal });
    signal.throwIfAborted();
    return path;
  };
  try {
    for (const [index, { name, type, bytes, frames }] of attachments.entries()) {
      const path = await save(`attachment-${index + 1}.${AI_MEDIA_EXTENSIONS[type]}`, bytes);
      if (type.startsWith("image/")) {
        images.push(path);
        files.push({ name, path, kind: "image" });
        continue;
      }
      const storedFrames = [];
      for (const [frameIndex, frame] of (frames ?? []).entries()) {
        const path = await save(`attachment-${index + 1}-frame-${frameIndex + 1}.jpg`, frame.bytes);
        storedFrames.push({ path, seconds: frame.seconds });
        images.push(path);
      }
      files.push({ name, path, kind: "video", frames: storedFrames });
    }
    return { files, images, discard };
  } catch (error) {
    await discard();
    throw error;
  }
}
