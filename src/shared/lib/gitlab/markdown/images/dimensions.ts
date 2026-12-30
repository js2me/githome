import { gitlabFilesKey } from '@/shared/api/gitlab/queries/core/keys';
import type { GitLabConnection } from '@/shared/lib/gitlab/connection/connection';

const limit = 256;
const dimensions = new Map<string, { width: number; height: number }>();

export function reserveRepositoryImage(
  image: HTMLImageElement,
  connection: GitLabConnection,
  projectId: number,
  ref: string,
  path: string,
  signal: AbortSignal,
) {
  const key = JSON.stringify([
    ...gitlabFilesKey(connection, projectId),
    ref,
    path,
  ]);
  const known = dimensions.get(key);
  const previous = image.getAttribute('style');
  if (known) {
    const { width, height } = known;
    const explicitWidth = image.hasAttribute('width') || image.style.width;
    const explicitHeight = image.hasAttribute('height') || image.style.height;
    if (!explicitWidth) {
      const fixedHeight = image.style.height?.endsWith('px')
        ? Number.parseFloat(image.style.height)
        : Number(image.getAttribute('height'));
      const reserved = fixedHeight > 0 ? (fixedHeight * width) / height : width;
      image.style.width = `${reserved}px`;
    }
    if (!(explicitWidth && explicitHeight) && !image.style.aspectRatio)
      image.style.aspectRatio = `${width} / ${height}`;
    // In Chromium a missing src lets the alt text stretch the image box.
    // Keep it accessible but clip it until the actual pixels arrive.
    image.style.overflow = 'hidden';
    image.style.minHeight = '0';
    image.style.opacity = '0';
  }

  const restore = () => {
    image.removeEventListener('error', failed);
    image.removeEventListener('load', loaded);
    if (known) {
      if (previous == null) image.removeAttribute('style');
      else image.setAttribute('style', previous);
    }
    signal.removeEventListener('abort', restore);
  };
  const failed = () => {
    if (dimensions.get(key) === known) dimensions.delete(key);
    restore();
  };
  const loaded = () => {
    restore();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) return;
    // Keep only intrinsic dimensions, never images, blob URLs or credentials.
    dimensions.delete(key);
    dimensions.set(key, { width, height });
    if (dimensions.size > limit)
      dimensions.delete(dimensions.keys().next().value!);
  };
  signal.addEventListener('abort', restore, { once: true });
  const observe = () => {
    image.addEventListener('error', failed, { once: true });
    image.addEventListener('load', loaded, { once: true });
  };
  return { observe, failed };
}
