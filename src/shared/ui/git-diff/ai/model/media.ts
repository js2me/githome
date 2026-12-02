import {
  AI_MEDIA_EXTENSIONS,
  AI_MEDIA_FRAME_BYTES,
  AI_MEDIA_FRAME_COUNT,
  AI_MEDIA_NAME_LIMIT,
  type AiMediaAttachment,
  type AiMediaType,
  isAiMediaType,
} from '@/shared/lib/ai/media';

export const AI_MEDIA_ACCEPT = [
  ...Object.keys(AI_MEDIA_EXTENSIONS),
  ...Object.values(AI_MEDIA_EXTENSIONS).map((extension) => `.${extension}`),
  '.jpeg',
].join(',');

export function aiFileType(file: File): AiMediaType | undefined {
  if (isAiMediaType(file.type)) return file.type;
  if (file.type && file.type !== 'application/octet-stream') return undefined;
  const extension = file.name.split('.').pop()?.toLowerCase();
  if (extension === 'jpeg') return 'image/jpeg';
  return (Object.keys(AI_MEDIA_EXTENSIONS) as AiMediaType[]).find(
    (type) => AI_MEDIA_EXTENSIONS[type] === extension,
  );
}

function waitForVideo(
  video: HTMLVideoElement,
  event: 'loadeddata' | 'seeked',
  signal: AbortSignal,
  start: () => void,
) {
  return new Promise<boolean>((resolve) => {
    function finish(ready: boolean) {
      signal.removeEventListener('abort', fail);
      video.removeEventListener(event, success);
      video.removeEventListener('error', fail);
      resolve(ready);
    }
    const success = () => finish(true);
    const fail = () => finish(false);
    if (signal.aborted) return fail();
    video.addEventListener(event, success, { once: true });
    video.addEventListener('error', fail, { once: true });
    signal.addEventListener('abort', fail, { once: true });
    try {
      start();
    } catch {
      fail();
    }
  });
}

async function sampleVideo(file: File, type: AiMediaType, signal: AbortSignal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  const source = URL.createObjectURL(
    file.type === type ? file : new Blob([file], { type }),
  );
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  const frames: NonNullable<AiMediaAttachment['frames']> = [];
  try {
    if (
      !(await waitForVideo(video, 'loadeddata', deadline, () => {
        video.src = source;
      })) ||
      !video.videoWidth ||
      !video.videoHeight
    )
      return frames;

    const canvas = document.createElement('canvas');
    const scale = Math.min(
      1,
      720 / Math.max(video.videoWidth, video.videoHeight),
    );
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) return frames;

    const duration = video.duration;
    for (let i = 0; i < AI_MEDIA_FRAME_COUNT && !deadline.aborted; i++) {
      const seconds =
        Number.isFinite(duration) && duration > 0
          ? duration * ((i + 0.5) / AI_MEDIA_FRAME_COUNT)
          : 0;
      if (
        Math.abs(video.currentTime - seconds) > 0.01 &&
        !(await waitForVideo(video, 'seeked', deadline, () => {
          video.currentTime = seconds;
        }))
      )
        break;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.8),
      );
      if (blob && blob.size <= AI_MEDIA_FRAME_BYTES) {
        frames.push({
          seconds: video.currentTime,
          bytes: await blob.arrayBuffer(),
        });
      }
      if (!seconds) break;
    }
  } catch {
    // Unsupported codecs can still be attached as the original file.
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(source);
  }
  return frames;
}

export async function readAiMedia(
  file: File,
  type: AiMediaType,
  signal: AbortSignal,
): Promise<AiMediaAttachment> {
  const [bytes, frames] = await Promise.all([
    file.arrayBuffer(),
    type.startsWith('video/') ? sampleVideo(file, type, signal) : undefined,
  ]);
  signal.throwIfAborted();
  return {
    name:
      Array.from(file.name)
        .filter((character) => character >= ' ' && character !== '\x7f')
        .join('')
        .slice(0, AI_MEDIA_NAME_LIMIT) || 'attachment',
    type,
    bytes,
    ...(frames?.length ? { frames } : {}),
  };
}
