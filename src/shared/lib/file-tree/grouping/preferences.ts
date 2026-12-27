import { action, computed, observable } from '@xmob/core';
import { t } from '@/shared/lib/i18n';
import {
  type ChangeFileCategory,
  type ChangeFileGrouping,
  type CustomFileCategory,
  changeFileCategories,
  type EditablePresetFileCategory,
  getChangeFileCategory,
  isCustomFileCategory,
  isEditablePresetFileCategory,
  isPresetFileCategory,
  type PresetFileCategory,
  presetFileRules,
} from '../change-file-category';

interface CustomFileGroup {
  readonly id: CustomFileCategory;
  readonly name: string;
  readonly patterns: readonly string[];
}

interface PresetFileGroupOverride {
  readonly id: EditablePresetFileCategory;
  readonly patterns: readonly string[];
}

export type FileGroup =
  | PresetFileCategory
  | CustomFileGroup
  | PresetFileGroupOverride;

export const isValidGroupPattern = (pattern: string) => {
  if (!pattern.trim()) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
};

const hasValidPatterns = (patterns: unknown): patterns is string[] =>
  Array.isArray(patterns) &&
  patterns.every(
    (pattern) => typeof pattern === 'string' && isValidGroupPattern(pattern),
  );

const isFileGroup = (value: unknown): value is FileGroup => {
  if (isPresetFileCategory(value)) return true;
  if (!value || typeof value !== 'object') return false;
  const { id, name, patterns } = value as Record<string, unknown>;
  if (!hasValidPatterns(patterns)) return false;
  if (isEditablePresetFileCategory(id)) return !('name' in value);
  return (
    isCustomFileCategory(id) &&
    typeof name === 'string' &&
    !!name.trim() &&
    !!patterns.length
  );
};

export const getFileGroupId = (group: FileGroup) =>
  typeof group === 'string' ? group : group.id;

const getPresetPatterns = (id: PresetFileCategory) =>
  presetFileRules
    .filter((rule) => rule.category === id)
    .flatMap((rule) => rule.patterns.map((pattern) => pattern.source));

export const getFileGroupPatterns = (group: FileGroup) =>
  typeof group === 'string' ? getPresetPatterns(group) : group.patterns;

const storageKey = 'githome:changes-file-tree:groups';

const readGroups = (): readonly FileGroup[] => {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (Array.isArray(saved)) {
      const groups = new Map<ChangeFileCategory, FileGroup>();
      for (const group of saved) {
        if (isFileGroup(group)) {
          const id = getFileGroupId(group);
          if (!groups.has(id)) groups.set(id, group);
        }
      }
      for (const category of changeFileCategories) {
        if (!groups.has(category)) groups.set(category, category);
      }
      return [...groups.values()];
    }
  } catch {
    // Fall back to the preset when the preference is unavailable.
  }
  return changeFileCategories;
};

const groups = observable.box(readGroups(), { deep: false });

globalThis.addEventListener?.(
  'storage',
  action((event: StorageEvent) => {
    if (event.key === storageKey || event.key === null)
      groups.set(readGroups());
  }),
);

const update = (value: readonly FileGroup[]) => {
  groups.set(value);
  try {
    globalThis.localStorage?.setItem(storageKey, JSON.stringify(value));
  } catch {
    // Keep the change in memory when storage is unavailable.
  }
};

const grouping = computed<ChangeFileGrouping>(() => {
  const items = groups.get();
  const custom: { id: CustomFileCategory; patterns: RegExp[] }[] = [];
  const presetPatterns = new Map<PresetFileCategory, readonly string[]>();
  for (const group of items) {
    if (typeof group === 'string') continue;
    if ('name' in group) {
      custom.push({
        id: group.id,
        patterns: group.patterns.map((pattern) => new RegExp(pattern)),
      });
    } else {
      presetPatterns.set(group.id, group.patterns);
    }
  }
  const rules = presetPatterns.size
    ? presetFileRules.map((rule) => {
        const overrides = presetPatterns.get(rule.category);
        if (!overrides) return rule;
        const siblings = presetFileRules.filter(
          ({ category }) => category === rule.category,
        );
        // Keep unchanged rules at their existing priority, even for presets
        // such as docs that match in more than one place.
        const patterns = overrides
          .filter((source) => {
            const original = siblings.find((sibling) =>
              sibling.patterns.some((pattern) => pattern.source === source),
            );
            return (original ?? siblings[0]) === rule;
          })
          .map((source) => new RegExp(source, 'i'));
        return { ...rule, patterns };
      })
    : presetFileRules;
  return {
    order: items.map(getFileGroupId),
    classify(path, generated) {
      return (
        custom.find(({ patterns }) =>
          patterns.some((pattern) => pattern.test(path)),
        )?.id ?? getChangeFileCategory(path, generated, rules)
      );
    },
  };
});

export const reviewFileGroups = {
  get items() {
    return groups.get();
  },

  get grouping() {
    return grouping.get();
  },

  get isDefault() {
    const items = groups.get();
    return (
      items.length === changeFileCategories.length &&
      changeFileCategories.every((category, index) => items[index] === category)
    );
  },

  restoreDefaults: action(() => update(changeFileCategories)),

  move: action((id: ChangeFileCategory, direction: -1 | 1) => {
    const next = [...groups.get()];
    const from = next.findIndex((group) => getFileGroupId(group) === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= next.length) return;
    [next[from], next[to]] = [next[to], next[from]];
    update(next);
  }),

  moveBefore: action(
    (id: ChangeFileCategory, before: ChangeFileCategory | null) => {
      if (id === before) return;
      const items = groups.get();
      const from = items.findIndex((group) => getFileGroupId(group) === id);
      const to =
        before === null
          ? items.length
          : items.findIndex((group) => getFileGroupId(group) === before);
      if (from < 0 || to < 0 || to === from + 1) return;
      const next = [...items];
      const [group] = next.splice(from, 1);
      next.splice(from < to ? to - 1 : to, 0, group);
      update(next);
    },
  ),

  save: action(
    (name: string, patterns: readonly string[], id?: CustomFileCategory) => {
      const next = groups.get();
      const group = {
        id: id ?? (`custom:${crypto.randomUUID()}` as const),
        name: name.trim(),
        patterns: [...patterns],
      };
      if (!isFileGroup(group)) return;
      update(
        id
          ? next.map((item) => (getFileGroupId(item) === id ? group : item))
          : [...next, group],
      );
    },
  ),

  savePreset: action(
    (id: EditablePresetFileCategory, patterns: readonly string[]) => {
      if (!hasValidPatterns(patterns)) return;
      const original = getPresetPatterns(id);
      const replacement =
        original.length === patterns.length &&
        original.every((pattern, index) => pattern === patterns[index])
          ? id
          : { id, patterns: [...patterns] };
      update(
        groups
          .get()
          .map((group) => (getFileGroupId(group) === id ? replacement : group)),
      );
    },
  ),

  resetPreset: action((id: EditablePresetFileCategory) => {
    update(
      groups.get().map((group) => (getFileGroupId(group) === id ? id : group)),
    );
  }),

  remove: action((id: CustomFileCategory) => {
    update(groups.get().filter((group) => getFileGroupId(group) !== id));
  }),
};

export const getReviewFileGroupLabel = (
  category: ChangeFileCategory,
): string => {
  if (!isCustomFileCategory(category)) return t(`review.fileGroup.${category}`);
  return (
    groups
      .get()
      .find(
        (group): group is CustomFileGroup =>
          typeof group !== 'string' && 'name' in group && group.id === category,
      )?.name ?? category
  );
};
