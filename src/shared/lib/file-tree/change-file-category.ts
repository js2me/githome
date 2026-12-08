export const changeFileCategories = [
  'implementation',
  'tests',
  'e2e',
  'configuration',
  'ci',
  'dependencies',
  'docs',
  'assets',
  'generated',
] as const;

export type PresetFileCategory = (typeof changeFileCategories)[number];
export type EditablePresetFileCategory = Exclude<
  PresetFileCategory,
  'implementation'
>;
export type CustomFileCategory = `custom:${string}`;
export type ChangeFileCategory = PresetFileCategory | CustomFileCategory;

export const isPresetFileCategory = (
  value: unknown,
): value is PresetFileCategory =>
  changeFileCategories.some((category) => category === value);

export const isEditablePresetFileCategory = (
  value: unknown,
): value is EditablePresetFileCategory =>
  isPresetFileCategory(value) && value !== 'implementation';

export const isCustomFileCategory = (
  value: unknown,
): value is CustomFileCategory =>
  typeof value === 'string' && value.startsWith('custom:') && value.length > 7;

const file = (pattern: RegExp) => new RegExp(`(?:^|/)${pattern.source}$`, 'i');
const directory = (pattern: RegExp) =>
  new RegExp(`(?:^|/)${pattern.source}/`, 'i');
const suffix = (pattern: RegExp) => new RegExp(pattern.source, 'i');

interface PresetFileRule {
  category: PresetFileCategory;
  patterns: readonly RegExp[];
  generated?: boolean;
}

// Classification priority is independent of display order. In particular,
// documentation extensions outrank test paths, but docs directories do not.
export const presetFileRules: readonly PresetFileRule[] = [
  {
    category: 'dependencies',
    patterns: [
      file(
        /(?:package\.json|pnpm-workspace\.ya?ml|pnpm-lock\.yaml|yarn\.lock|package-lock\.json|npm-shrinkwrap\.json|bun\.lockb?|composer\.(?:json|lock)|cargo\.(?:toml|lock)|gemfile(?:\.lock)?|pyproject\.toml|poetry\.lock|uv\.lock|go\.(?:mod|sum)|requirements(?:[-.][\w-]+)?\.txt)/,
      ),
    ],
  },
  {
    category: 'generated',
    generated: true,
    patterns: [
      directory(/(?:dist|generated|__generated__|coverage|node_modules)/),
      suffix(/\.(?:generated|gen|min)\.[^/.]+$/),
    ],
  },
  {
    category: 'ci',
    patterns: [
      directory(
        /(?:\.github\/(?:workflows|actions)|\.circleci|\.gitlab\/ci|\.buildkite)/,
      ),
      file(
        /(?:\.gitlab-ci\.ya?ml|jenkinsfile|azure-pipelines\.ya?ml|bitbucket-pipelines\.ya?ml|dockerfile(?:\.[^/]+)?|[^/]+\.dockerfile|\.dockerignore|makefile|(?:docker-)?compose(?:\.[^/]+)?\.ya?ml)/,
      ),
    ],
  },
  {
    category: 'docs',
    patterns: [
      suffix(/\.(?:md|mdx|rst|adoc)$/),
      file(/(?:readme|license|changelog|contributing)(?:\.[^/]*)?/),
    ],
  },
  {
    category: 'e2e',
    patterns: [
      directory(/(?:e2e|__e2e__|cypress|playwright)/),
      file(/(?:[^/]*\.)?e2e(?:\.[^/]*)?/),
      file(/(?:playwright|cypress)\.config\.[^/]*/),
    ],
  },
  {
    category: 'tests',
    patterns: [
      directory(
        /(?:tests?|__tests__|specs?|__snapshots__|__fixtures__|testdata)/,
      ),
      suffix(/(?:\.(?:test|spec)|_test)\.[^/.]+$|\.snap$/),
      file(/test_[^/.]+\.[^/.]+/),
      file(/(?:jest|vitest)\.(?:config|setup)\.[^/]*/),
    ],
  },
  {
    category: 'configuration',
    patterns: [
      directory(/(?:\.vscode|\.idea)/),
      file(
        /(?:tsconfig(?:\.[^/]+)?\.json|jsconfig\.json|biome\.jsonc?|\.env(?:\.[^/]+)?|\.[\w-]+rc(?:\.[^/]+)?|\.(?:gitignore|gitattributes|editorconfig))/,
      ),
      suffix(/\.config\.[^/.]+$|^config\.[^/.]+$/),
    ],
  },
  {
    category: 'docs',
    patterns: [directory(/docs?/)],
  },
  {
    category: 'assets',
    patterns: [
      suffix(
        /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|woff2?|ttf|otf|mp[34]|ogg|wav|webm|pdf)$/,
      ),
    ],
  },
];

export const getChangeFileCategory = (
  path: string,
  generated = false,
  rules = presetFileRules,
): PresetFileCategory => {
  for (const rule of rules) {
    if (
      (generated && rule.generated) ||
      rule.patterns.some((pattern) => pattern.test(path))
    ) {
      return rule.category;
    }
  }
  return 'implementation';
};

export interface ChangeFileGrouping {
  readonly order: readonly ChangeFileCategory[];
  classify(path: string, generated?: boolean): ChangeFileCategory;
}

export const presetFileGrouping: ChangeFileGrouping = {
  order: changeFileCategories,
  classify: getChangeFileCategory,
};
