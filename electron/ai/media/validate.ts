import {
  AI_MEDIA_COUNT,
  AI_MEDIA_FRAME_BYTES,
  AI_MEDIA_FRAME_COUNT,
  AI_MEDIA_NAME_LIMIT,
  AI_MEDIA_TOTAL_BYTES,
  type AiMediaAttachment,
  aiMediaSizeLimit,
  isAiMediaType,
} from "../../../src/shared/lib/ai/media";

const isBytes = (value: unknown, max: number): value is ArrayBuffer =>
  value instanceof ArrayBuffer && value.byteLength > 0 && value.byteLength <= max;

export function isAiMediaBatch(input: unknown): input is AiMediaAttachment[] {
  if (!Array.isArray(input) || input.length > AI_MEDIA_COUNT) return false;
  let total = 0;
  for (const item of input) {
    const value = item as Partial<AiMediaAttachment> | null | undefined;
    if (
      !value ||
      !isAiMediaType(value.type) ||
      typeof value.name !== "string" ||
      !value.name.length ||
      value.name.length > AI_MEDIA_NAME_LIMIT ||
      /[\u0000-\u001f\u007f]/.test(value.name) ||
      !isBytes(value.bytes, aiMediaSizeLimit(value.type))
    ) return false;
    total += value.bytes.byteLength;
    if (total > AI_MEDIA_TOTAL_BYTES) return false;
    if (value.frames !== undefined && (
      !value.type.startsWith("video/") ||
      !Array.isArray(value.frames) ||
      value.frames.length > AI_MEDIA_FRAME_COUNT ||
      !value.frames.every((frame) =>
        frame && Number.isFinite(frame.seconds) && frame.seconds >= 0 &&
        isBytes(frame.bytes, AI_MEDIA_FRAME_BYTES),
      )
    )) return false;
  }
  return true;
}
