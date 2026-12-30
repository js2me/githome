import type { Choice } from './sections';

// A hidden settings fieldset is disabled while another action is open.
// Its inputs still hold the draft, even though they aren't in FormData.
export function trackDraft(scope: Element | null) {
  if (!scope) return;
  const fields = scope.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >('input, select, textarea');
  const changed = Array.from(fields, (field) => {
    if (field instanceof HTMLInputElement && field.type === 'password')
      return () => !!field.value;
    if (field instanceof HTMLInputElement && field.type === 'file')
      return () => !!field.files?.length;
    if (field instanceof HTMLInputElement && field.type === 'checkbox') {
      const initial = field.checked;
      return () => field.checked !== initial;
    }
    const initial = field.value;
    return () => field.value !== initial;
  });
  return () => changed.some((check) => check());
}

export function hasDraftFields(action?: Choice) {
  return (
    action === 'createGroup' ||
    action === 'createProject' ||
    action === 'importGroup' ||
    action === 'importProject' ||
    action === 'mirrors' ||
    action === 'pull' ||
    action === 'fork'
  );
}
