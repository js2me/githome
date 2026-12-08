import { action, computed, observable } from 'mobx';
import { t } from '@/shared/lib/i18n';
import {
  type ChangeFileCategory,
  type ChangeFileGrouping,
  type CustomFileCategory,
  changeFileCategories,
  getChangeFileCategory,
  isCustomFileCategory,
  isPresetFileCategory,
  type PresetFileCategory,
} from '../change-file-category';

interface CustomFileGroup {
  readonly id: CustomFileCategory;
  readonly name: string;
  readonly patterns: readonly string[];
}

export type FileGroup = PresetFileCategory | CustomFileGroup;

export const isValidGroupPattern = (pattern: string) => {
  if (!pattern.trim()) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
};

const isCustomFileGroup = (value: unknown): value is CustomFileGroup => {
  if (!value || typeof value !== 'object') return false;
  const { id, name, patterns } = value as Partial<CustomFileGroup>;
  return (
    isCustomFileCategory(id) &&
    typeof name === 'string' &&
    !!name.trim() &&
    Array.isArray(patterns) &&
    !!patterns.length &&
    patterns.every(
      (pattern) => typeof pattern === 'string' && isValidGroupPattern(pattern),
    )
  );
};

const getId = (group: FileGroup) =>
  typeof group === 'string' ? group : group.id;

const storageKey = 'githome:changes-file-tree:groups';

const readGroups = (): readonly FileGroup[] => {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    const saved: unknown = JSON.parse(raw ?? 'null');
    if (Array.isArray(saved)) {
      const groups = new Map<ChangeFileCategory, FileGroup>();
      for (const group of saved) {
        if (isPresetFileCategory(group) || isCustomFileGroup(group)) {
          const id = getId(group);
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
  const custom = items.flatMap((group) =>
    typeof group === 'string'
      ? []
      : [
          {
            id: group.id,
            patterns: group.patterns.map((pattern) => new RegExp(pattern)),
          },
        ],
  );
  return {
    order: items.map(getId),
    classify(path, generated) {
      return (
        custom.find(({ patterns }) =>
          patterns.some((pattern) => pattern.test(path)),
        )?.id ?? getChangeFileCategory(path, generated)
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

  move: action((id: ChangeFileCategory, direction: -1 | 1) => {
    const next = [...groups.get()];
    const from = next.findIndex((group) => getId(group) === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= next.length) return;
    [next[from], next[to]] = [next[to], next[from]];
    update(next);
  }),

  save: action(
    (name: string, patterns: readonly string[], id?: CustomFileCategory) => {
      const next = groups.get();
      const group = {
        id: id ?? (`custom:${crypto.randomUUID()}` as const),
        name: name.trim(),
        patterns: [...patterns],
      };
      if (!isCustomFileGroup(group)) return;
      update(
        id
          ? next.map((item) => (getId(item) === id ? group : item))
          : [...next, group],
      );
    },
  ),

  remove: action((id: CustomFileCategory) => {
    update(groups.get().filter((group) => getId(group) !== id));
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
          typeof group !== 'string' && group.id === category,
      )?.name ?? category
  );
};
