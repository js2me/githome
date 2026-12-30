import type { Choice, Section } from './sections';

// A hidden settings fieldset is disabled while another action is open.
// Its inputs still hold the draft, even though they aren't in FormData.
export function trackDraft(scope: Element | null) {
  if (!scope) return;
  const fields = scope.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >('input, select, textarea');
  const changed = Array.from(fields, (field) => {
    const section = field.closest<HTMLElement>('[data-settings-section]')
      ?.dataset.settingsSection;
    const check = (edited: () => boolean) => ({ section, edited });
    if (field instanceof HTMLInputElement && field.type === 'password')
      return check(() => !!field.value);
    if (field instanceof HTMLInputElement && field.type === 'file')
      return check(() => !!field.files?.length);
    if (field instanceof HTMLInputElement && field.type === 'checkbox') {
      const initial = field.checked;
      return check(() => field.checked !== initial);
    }
    const initial = field.value;
    return check(() => field.value !== initial);
  });
  return (section?: Section) =>
    changed.some(
      (item) => (!section || item.section === section) && item.edited(),
    );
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
