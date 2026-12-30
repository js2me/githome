import { LocalizedError } from '@/shared/lib/i18n/localized-error';

export const maxNewTopics = 50;
export const topicKey = (name: string) => name.toLowerCase();
export function topicName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value === value.trim() &&
    !/[,\n\r\0]/.test(value)
  );
}
export function knownTopics(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(topicName);
}
export function topicNames(...values: string[]) {
  const result = new Map<string, string>();
  for (const value of values) {
    for (const text of value.split(',')) {
      const name = text.trim();
      const key = topicKey(name);
      if (topicName(name) && !result.has(key)) result.set(key, name);
    }
  }
  return [...result.values()];
}
export function addedTopics(before: string[], after: string[]) {
  const existing = new Set(before.map(topicKey));
  return after.filter((name) => !existing.has(topicKey(name)));
}
export function sameTopics(original: unknown, next: unknown) {
  return (
    knownTopics(original) &&
    knownTopics(next) &&
    original.length === next.length &&
    !addedTopics(original, next).length &&
    !addedTopics(next, original).length
  );
}
export function verifyTopics(values: unknown, original: string[] = []) {
  if (!knownTopics(values) || topicNames(...values).length !== values.length)
    throw new LocalizedError('projectTopics.invalid');
  if (addedTopics(original, values).length > maxNewTopics)
    throw new LocalizedError('projectTopics.limit');
}
export function topicFilter(value: unknown) {
  if (typeof value !== 'string' || /[\r\n\0]/.test(value)) return [];
  const names = topicNames(value);
  return names.length <= maxNewTopics ? names : [];
}
