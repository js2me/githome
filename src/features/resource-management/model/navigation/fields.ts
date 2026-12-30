import { t } from '@/shared/lib/i18n';
import type { Section } from '../sections';
import type { Item } from './items';

const rules = [
  ['approval-settings', 'approvalDefaults.title', 'approvalDefaults.entry'],
  ['target-rules', 'targetRules.title', 'targetRules.entry'],
  ['status-services', 'statusServices.title', 'statusServices.entry'],
] as const;

// Only index the text next to a setting. Form values, option lists and
// credentials from the action panel must never become search results.
function caption(control: HTMLElement) {
  const label = control.closest('label');
  if (!label) return;
  return Array.from(label.childNodes)
    .filter(
      (node) =>
        node.nodeType === Node.TEXT_NODE ||
        (node instanceof HTMLSpanElement &&
          !node.classList.contains('gh-hint')),
    )
    .map((node) => node.textContent?.trim())
    .filter(Boolean)
    .join(' ');
}

export function settingsItems(root: Element | null, sections: Section[]) {
  const items: Item[] = [];
  if (!root) return items;
  const controls = root.querySelectorAll<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >(
    'input[name]:not([type=hidden],[type=file],[type=password]), select[name], textarea[name]',
  );
  for (const field of controls) {
    const panel = field.closest<HTMLElement>('[data-settings-section]');
    const section = sections.find(
      (key) => key === panel?.dataset.settingsSection,
    );
    if (
      !section ||
      field.disabled ||
      field.closest('fieldset[hidden]:not([data-resource-settings])')
    )
      continue;
    const label = caption(field);
    if (!label) continue;
    items.push({
      section,
      id: field.name,
      label,
      target: `[name="${CSS.escape(field.name)}"]`,
    });
  }
  if (sections.includes('merge'))
    for (const [id, label, hint] of rules) {
      const target = `[data-${id}]`;
      if (root.querySelector(target))
        items.push({
          section: 'merge',
          id,
          label: t(label),
          keywords: t(hint),
          target,
        });
    }
  return items;
}

export function revealSetting(body: HTMLElement, selector: string) {
  const target = body.querySelector<HTMLElement>(selector);
  if (!target || target.closest('[hidden]')) return;
  const parent = target.closest('details');
  if (parent) parent.open = true;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'center', inline: 'nearest' });
}
