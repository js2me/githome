import type {
  ReviewFileChange,
  ReviewImagePoint,
  ReviewNotePosition,
} from '@/shared/api/forge/review-contracts';

type Coordinates = Pick<ReviewNotePosition, 'x' | 'y' | 'width' | 'height'>;
type Dimensions = Pick<ReviewImagePoint, 'width' | 'height'>;

export function validImagePoint(point: Coordinates): point is ReviewImagePoint {
  const { width, height, x, y } = point;
  return (
    typeof width === 'number' &&
    Number.isSafeInteger(width) &&
    width > 0 &&
    typeof height === 'number' &&
    Number.isSafeInteger(height) &&
    height > 0 &&
    typeof x === 'number' &&
    x >= 0 &&
    x <= width &&
    typeof y === 'number' &&
    y >= 0 &&
    y <= height
  );
}

export function imagePointFromClient(
  image: Dimensions,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  pointer: Pick<MouseEvent, 'clientX' | 'clientY'>,
) {
  if (rect.width <= 0 || rect.height <= 0) return;
  const { width, height } = image;
  const x = ((pointer.clientX - rect.left) * width) / rect.width;
  const y = ((pointer.clientY - rect.top) * height) / rect.height;
  if (!validImagePoint({ width, height, x, y })) return;
  return { width, height, x: Math.round(x), y: Math.round(y) };
}

// GitLab's image overlay is attached to the new blob. Image positions do not
// have an old/new side field. Do not infer a side from matching sizes alone.
export function imageAnchor(
  position: ReviewNotePosition | undefined | null,
  change: Pick<ReviewFileChange, 'old_path' | 'new_path' | 'deleted_file'>,
  refs: { base?: string | null; head?: string | null; start?: string | null },
  image?: Dimensions,
): ReviewImagePoint | undefined {
  if (
    !image ||
    !refs.base ||
    !refs.head ||
    !refs.start ||
    change.deleted_file ||
    position?.position_type !== 'image' ||
    position.head_sha !== refs.head ||
    position.base_sha !== refs.base ||
    position.start_sha !== refs.start ||
    position.new_path !== change.new_path ||
    (position.old_path && position.old_path !== change.old_path) ||
    !validImagePoint(position) ||
    position.width !== image.width ||
    position.height !== image.height
  )
    return;
  const { x, y, width, height } = position;
  return { x, y, width, height };
}
