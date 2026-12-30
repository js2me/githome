export const periods = ['created', 'updated', 'merged', 'deployed'] as const;
export type Period = (typeof periods)[number];
export type DateField = `${Period}_${'after' | 'before'}`;
export const dateFields = periods.flatMap((name): DateField[] => [
  `${name}_after`,
  `${name}_before`,
]);
export const excludedFields = [
  'not_author',
  'not_reviewer',
  'not_assignee',
  'not_labels',
  'not_milestone',
  'not_reaction',
] as const;
export const advancedFields = [
  'search_in',
  'scope',
  'reviewer_id',
  'assignee_id',
  'approved_by',
  'approver_ids',
  'merge_user',
  'reaction',
  'environment',
  'source_project_id',
  'non_archived',
  ...excludedFields,
  ...dateFields,
] as const;
export type AdvancedField = (typeof advancedFields)[number];
export type AdvancedFilters = Partial<Record<AdvancedField, string>>;
export type Presence = 'Any' | 'None';

export const presence = (value: unknown): Presence | undefined =>
  value === 'Any' || value === 'None' ? value : undefined;
export const positiveId = (value: string) =>
  /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

export function tokens(value: string | undefined, users = false) {
  return [
    ...new Set(
      (value ?? '')
        .split(',')
        .map((part) => {
          const text = part.trim();
          return users ? text.replace(/^@/, '') : text;
        })
        .filter(Boolean),
    ),
  ];
}

export function validApprovals(value?: string) {
  const parts = tokens(value, true);
  if (!parts.length || presence(value?.trim())) return true;
  if (parts.length > 5 || parts.some(presence)) return false;
  if (!parts.some((part) => part.startsWith('#'))) return true;
  return parts.every(
    (part) => part.startsWith('#') && positiveId(part.slice(1)),
  );
}

export function parseDateTime(value: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d\d:\d\d)?$/.test(
      value,
    )
  )
    return;
  const calendar = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (
    !Number.isFinite(calendar.valueOf()) ||
    calendar.toISOString().slice(0, 10) !== value.slice(0, 10)
  )
    return;
  const date = new Date(value);
  if (!Number.isNaN(date.valueOf())) return date.toISOString();
}

export function localDateTime(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return '';
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, -1)
    .replace(/\.000$/, '')
    .replace(/:00:00$/, ':00');
}

function normalize(name: AdvancedField, value: string) {
  switch (name) {
    case 'search_in':
      return value === 'description' || value === 'title,description'
        ? value
        : undefined;
    case 'scope':
      return ['assigned_to_me', 'reviews_for_me', 'created_by_me'].includes(
        value,
      )
        ? value
        : undefined;
    case 'assignee_id':
    case 'reviewer_id':
      return presence(value) ?? (positiveId(value) ? value : undefined);
    case 'approved_by':
    case 'approver_ids': {
      const parts = tokens(value, name === 'approved_by');
      if (presence(value)) return value;
      if (
        parts.some(presence) ||
        !parts.length ||
        (name === 'approved_by' && !validApprovals(value)) ||
        (name === 'approver_ids' && !parts.every(positiveId))
      )
        return;
      return parts.join(',');
    }
    case 'merge_user':
    case 'not_author':
    case 'not_reviewer':
      return value.replace(/^@/, '');
    case 'not_assignee':
      return tokens(value, true).join(',');
    case 'not_labels':
      return tokens(value).join(',');
    case 'reaction':
    case 'not_reaction':
      return value.replace(/^:|:$/g, '');
    case 'environment':
    case 'not_milestone':
      return value;
    case 'source_project_id':
      return positiveId(value) ? value : undefined;
    case 'non_archived':
      return value === 'false' ? value : undefined;
    default:
      return parseDateTime(value);
  }
}
export function advancedFilters(
  input: Record<string, unknown>,
): AdvancedFilters {
  const result: AdvancedFilters = {};
  for (const field of advancedFields) {
    const raw = input[field];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const parsed = normalize(field, raw.trim());
    if (parsed) result[field] = parsed;
  }
  return result;
}
export function advancedFilterQuery(input: AdvancedFilters) {
  const filters = advancedFilters(input);
  return Object.fromEntries(
    advancedFields.map((field) => [field, filters[field] || null]),
  );
}
