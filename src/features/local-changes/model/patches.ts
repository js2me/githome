import type { ReviewFileChange } from '@/shared/api/forge/review-contracts';
import type {
  LocalChange,
  LocalCheckout,
  LocalCopiesApi,
} from '@/shared/lib/local-copies/types';

export const getLocalChange = (change: LocalChange): ReviewFileChange => ({
  old_path: change.oldPath ?? change.path,
  new_path: change.path,
  diff: '',
  new_file: change.status === 'added' || change.status === 'untracked',
  renamed_file: change.status === 'renamed',
  deleted_file: change.status === 'deleted',
  localGroup: change.group,
  localPreview: change.status === 'conflict' ? 'conflict' : 'loading',
});

export async function loadLocalChange(
  api: LocalCopiesApi,
  checkout: LocalCheckout,
  change: LocalChange,
): Promise<ReviewFileChange> {
  const file = getLocalChange(change);
  if (change.status === 'conflict') return file;
  try {
    const result = await api.diff(checkout.entry.id, change, checkout);
    if (result.ok) {
      const preview = result.value;
      return preview.kind === 'text'
        ? { ...file, diff: preview.text, localPreview: undefined }
        : { ...file, localPreview: preview.kind };
    }
  } catch {
    // An unavailable patch still has a row in the local file tree.
  }
  return { ...file, localPreview: 'unavailable' };
}
