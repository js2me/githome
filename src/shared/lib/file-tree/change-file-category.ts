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

export type ChangeFileCategory = (typeof changeFileCategories)[number];

export const getChangeFileCategory = (
  path: string,
  generated = false,
): ChangeFileCategory => {
  const normalized = path.toLowerCase();
  const segments = normalized.split('/');
  const name = segments.pop() ?? '';
  const hasDirectory = (pattern: RegExp) =>
    segments.some((part) => pattern.test(part));

  if (
    /^(?:package\.json|pnpm-workspace\.ya?ml|pnpm-lock\.yaml|yarn\.lock|package-lock\.json|npm-shrinkwrap\.json|bun\.lockb?|composer\.(?:json|lock)|cargo\.(?:toml|lock)|gemfile(?:\.lock)?|pyproject\.toml|poetry\.lock|uv\.lock|go\.(?:mod|sum)|requirements(?:[-.][\w-]+)?\.txt)$/.test(
      name,
    )
  ) {
    return 'dependencies';
  }

  if (
    generated ||
    hasDirectory(/^(?:dist|generated|__generated__|coverage|node_modules)$/) ||
    /\.(?:generated|gen|min)\.[^.]+$/.test(name)
  ) {
    return 'generated';
  }

  if (
    /(?:^|\/)(?:\.github\/(?:workflows|actions)|\.circleci|\.gitlab\/ci|\.buildkite)\//.test(
      normalized,
    ) ||
    /^(?:\.gitlab-ci\.ya?ml|jenkinsfile|azure-pipelines\.ya?ml|bitbucket-pipelines\.ya?ml|dockerfile(?:\..+)?|.+\.dockerfile|\.dockerignore|makefile|(?:docker-)?compose(?:\..+)?\.ya?ml)$/.test(
      name,
    )
  ) {
    return 'ci';
  }

  if (
    /\.(?:md|mdx|rst|adoc)$/.test(name) ||
    /^(?:readme|license|changelog|contributing)(?:\.|$)/.test(name)
  ) {
    return 'docs';
  }

  if (
    hasDirectory(/^(?:e2e|__e2e__|cypress|playwright)$/) ||
    /(?:^|\.)e2e(?:\.|$)|^(?:playwright|cypress)\.config\./.test(name)
  ) {
    return 'e2e';
  }

  if (
    hasDirectory(
      /^(?:tests?|__tests__|specs?|__snapshots__|__fixtures__|testdata)$/,
    ) ||
    /(?:\.(?:test|spec)|_test|^test_[^.]+)\.[^.]+$|\.snap$/.test(name) ||
    /^(?:jest|vitest)\.(?:config|setup)\./.test(name)
  ) {
    return 'tests';
  }

  if (
    hasDirectory(/^(?:\.vscode|\.idea)$/) ||
    /^(?:tsconfig(?:\..+)?\.json|jsconfig\.json|biome\.jsonc?|\.env(?:\..+)?|\.[\w-]+rc(?:\..+)?|\.(?:gitignore|gitattributes|editorconfig))$/.test(
      name,
    ) ||
    /\.config\.[^.]+$/.test(name) ||
    (segments.length === 0 && /^config\.[^.]+$/.test(name))
  ) {
    return 'configuration';
  }

  if (hasDirectory(/^docs?$/)) return 'docs';

  if (
    /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|woff2?|ttf|otf|mp[34]|ogg|wav|webm|pdf)$/.test(
      name,
    )
  ) {
    return 'assets';
  }

  return 'implementation';
};
