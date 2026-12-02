export const AI_MEDIA_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/ogg': 'ogv',
  'video/x-matroska': 'mkv',
} as const;

export type AiMediaType = keyof typeof AI_MEDIA_EXTENSIONS;
export const AI_MEDIA_COUNT = 4;
export const AI_MEDIA_TOTAL_BYTES = 64 * 1024 * 1024;
export const AI_MEDIA_IMAGE_BYTES = 10 * 1024 * 1024;
export const AI_MEDIA_FRAME_COUNT = 3;
export const AI_MEDIA_FRAME_BYTES = 1024 * 1024;
export const AI_MEDIA_NAME_LIMIT = 180;

export const isAiMediaType = (type: unknown): type is AiMediaType =>
  typeof type === 'string' && Object.hasOwn(AI_MEDIA_EXTENSIONS, type);

export const aiMediaSizeLimit = (type: AiMediaType) =>
  type.startsWith('image/') ? AI_MEDIA_IMAGE_BYTES : AI_MEDIA_TOTAL_BYTES;

export interface AiMediaAttachment {
  name: string;
  type: AiMediaType;
  bytes: ArrayBuffer;
  frames?: { seconds: number; bytes: ArrayBuffer }[];
}
