import { getLocale } from '@/shared/lib/i18n';
import type { ImageSize } from './preview';

export interface ReadyImage extends ImageSize {
  status: 'ready';
  url: string;
  path: string;
  bytes: number;
}

export type ImageMode = 'split' | 'swipe' | 'blend' | 'difference';

export interface ImagePair {
  before: ReadyImage;
  after: ReadyImage;
}

export interface ImageComparison {
  pair: ImagePair;
  mode: ImageMode;
  position: number;
  onMode: (mode: ImageMode) => void;
  onPosition: (position: number) => void;
}

// Use the same pixel scale on both sides, even when the two versions differ
// in dimensions. Avoid stretching one to the size of the other.
export function comparisonSize({ before, after }: ImagePair, mode: ImageMode) {
  return {
    width: Math.max(before.width, after.width) * (mode === 'split' ? 2 : 1),
    height: Math.max(before.height, after.height),
  };
}

export function formatImageBytes(bytes: number) {
  const size = Math.abs(bytes);
  const unit =
    size >= 1_000_000 ? 'megabyte' : size >= 1_000 ? 'kilobyte' : 'byte';
  const divisor =
    unit === 'megabyte' ? 1_000_000 : unit === 'kilobyte' ? 1_000 : 1;
  return new Intl.NumberFormat(getLocale(), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(bytes / divisor);
}

export function imageMetadata(image: ReadyImage) {
  return `${image.width} × ${image.height} · ${formatImageBytes(image.bytes)}`;
}
